'use strict';

/**
 * config/memoryMongo.js
 * ─────────────────────────────────────────────────────────────────────────────
 * High-fidelity, self-contained in-memory MongoDB engine.
 * Used for deterministic automated tests and as an offline/firewall-safe fallback
 * when MongoDB Atlas connection times out (e.g. dynamic IP not in Atlas whitelist).
 *
 * Implements:
 *  • Full cursor support (.sort, .skip, .limit, .project, .toArray)
 *  • Query operators: $in, $nin, $ne, $gt, $gte, $lt, $lte, $regex, $options, $exists, $or, $and
 *  • Update operators: $set, $unset, $inc, $push
 *  • Index creation & unique constraint enforcement
 *  • STRICT READ-ONLY enforcement on phd_admission_system.eligible_candidates
 *  • Automatic pre-seeding of all 13 department eligibility & marks collections
 */

const bcrypt = require('bcryptjs');
const { DEPARTMENTS, FOUR_WEEKEND_SESSIONS } = require('../models/departmentsData');
const { ALL_SECTION_A_POOL, getDisciplineQuestionPool } = require('../models/questionBankData');

// ── Match helpers ─────────────────────────────────────────────────────────────

function getNestedValue(obj, path) {
  if (!obj || typeof obj !== 'object') return undefined;
  if (!path.includes('.')) return obj[path];
  const parts = path.split('.');
  let curr = obj;
  for (const part of parts) {
    if (curr === null || curr === undefined) return undefined;
    curr = curr[part];
  }
  return curr;
}

function matchCondition(val, condition) {
  if (condition === null || condition === undefined || typeof condition !== 'object' || condition instanceof RegExp) {
    if (condition instanceof RegExp) {
      return condition.test(String(val || ''));
    }
    return val === condition;
  }

  // Operator object
  for (const [op, target] of Object.entries(condition)) {
    if (op === '$eq' && val !== target) return false;
    if (op === '$ne' && val === target) return false;
    if (op === '$in') {
      if (!Array.isArray(target)) return false;
      const matched = target.some((t) => {
        if (t instanceof RegExp) return t.test(String(val || ''));
        return t === val;
      });
      if (!matched) return false;
    }
    if (op === '$nin') {
      if (!Array.isArray(target)) return false;
      const matched = target.some((t) => {
        if (t instanceof RegExp) return t.test(String(val || ''));
        return t === val;
      });
      if (matched) return false;
    }
    if (op === '$gt' && !(val > target)) return false;
    if (op === '$gte' && !(val >= target)) return false;
    if (op === '$lt' && !(val < target)) return false;
    if (op === '$lte' && !(val <= target)) return false;
    if (op === '$exists') {
      const exists = val !== undefined;
      if (exists !== Boolean(target)) return false;
    }
    if (op === '$regex') {
      const flags = condition.$options || '';
      const regex = typeof target === 'string' ? new RegExp(target, flags) : target;
      if (!regex.test(String(val || ''))) return false;
    }
  }
  return true;
}

function matchDocument(doc, query) {
  if (!query || Object.keys(query).length === 0) return true;

  for (const [key, value] of Object.entries(query)) {
    if (key === '$or') {
      if (!Array.isArray(value) || value.length === 0) continue;
      const anyMatch = value.some((subQuery) => matchDocument(doc, subQuery));
      if (!anyMatch) return false;
      continue;
    }
    if (key === '$and') {
      if (!Array.isArray(value)) continue;
      const allMatch = value.every((subQuery) => matchDocument(doc, subQuery));
      if (!allMatch) return false;
      continue;
    }

    const val = getNestedValue(doc, key);
    if (!matchCondition(val, value)) {
      return false;
    }
  }
  return true;
}

// ── Cursor Class ──────────────────────────────────────────────────────────────

class MemoryCursor {
  constructor(docs, query = {}, projection = null) {
    this.rawDocs = docs.filter((d) => matchDocument(d, query));
    this.query = query;
    this.projection = projection;
    this.sortCriteria = null;
    this.skipCount = 0;
    this.limitCount = Infinity;
  }

  sort(criteria) {
    this.sortCriteria = criteria;
    return this;
  }

  skip(count) {
    this.skipCount = Math.max(0, parseInt(count, 10) || 0);
    return this;
  }

  limit(count) {
    this.limitCount = Math.max(0, parseInt(count, 10) || Infinity);
    return this;
  }

  project(projection) {
    this.projection = projection;
    return this;
  }

  async countDocuments() {
    return this.rawDocs.length;
  }

  async toArray() {
    let result = [...this.rawDocs];

    if (this.sortCriteria && typeof this.sortCriteria === 'object') {
      const entries = Object.entries(this.sortCriteria);
      result.sort((a, b) => {
        for (const [field, dir] of entries) {
          const aVal = getNestedValue(a, field);
          const bVal = getNestedValue(b, field);
          if (aVal === bVal) continue;
          if (aVal === undefined || aVal === null) return 1;
          if (bVal === undefined || bVal === null) return -1;
          if (dir === -1) {
            return aVal < bVal ? 1 : -1;
          } else {
            return aVal > bVal ? 1 : -1;
          }
        }
        return 0;
      });
    }

    if (this.skipCount > 0) {
      result = result.slice(this.skipCount);
    }
    if (this.limitCount < Infinity) {
      result = result.slice(0, this.limitCount);
    }

    // Apply projection if present
    if (this.projection && typeof this.projection === 'object') {
      const isExclusion = Object.values(this.projection).some((v) => v === 0);
      result = result.map((doc) => {
        const copy = JSON.parse(JSON.stringify(doc));
        if (isExclusion) {
          for (const [k, v] of Object.entries(this.projection)) {
            if (v === 0) delete copy[k];
          }
        } else {
          const projected = {};
          if (this.projection._id !== 0 && copy._id !== undefined) {
            projected._id = copy._id;
          }
          for (const [k, v] of Object.entries(this.projection)) {
            if (v === 1 && copy[k] !== undefined) projected[k] = copy[k];
          }
          return projected;
        }
        return copy;
      });
    } else {
      result = result.map((doc) => JSON.parse(JSON.stringify(doc)));
    }

    return result;
  }
}

// ── Collection Class ──────────────────────────────────────────────────────────

class MemoryCollection {
  constructor(name, dbName, strictReadOnly = false) {
    this.name = name;
    this.dbName = dbName;
    this.strictReadOnly = strictReadOnly;
    this.documents = [];
    this.indexes = [];
    this._nextId = 1;
  }

  _checkReadOnly() {
    if (this.strictReadOnly) {
      throw new Error(`CRITICAL_SAFETY_ERROR: ${this.dbName}.${this.name} is strictly READ-ONLY. Writes are rejected.`);
    }
  }

  async createIndex(keys, options = {}) {
    const name = Object.keys(keys).map(k => `${k}_1`).join('_');
    this.indexes.push({ keys, name, options });
    return name;
  }

  async indexes() {
    return [{ name: '_id_', key: { _id: 1 } }, ...this.indexes.map(i => ({ name: i.name, key: i.keys, ...i.options }))];
  }

  async dropIndex(name) {
    this.indexes = this.indexes.filter(i => i.name !== name);
    return true;
  }

  find(query = {}, options = {}) {
    return new MemoryCursor(this.documents, query, options.projection);
  }

  async findOne(query = {}, options = {}) {
    const cursor = new MemoryCursor(this.documents, query, options.projection);
    const arr = await cursor.limit(1).toArray();
    return arr[0] || null;
  }

  async countDocuments(query = {}) {
    const cursor = new MemoryCursor(this.documents, query);
    return cursor.countDocuments();
  }

  async insertOne(doc) {
    this._checkReadOnly();
    const cloned = JSON.parse(JSON.stringify(doc));
    if (!cloned._id) {
      cloned._id = `mem_${this.name}_${this._nextId++}_${Date.now()}`;
    }

    // Check unique indexes
    for (const idx of this.indexes) {
      if (idx.options && idx.options.unique) {
        const keyFields = Object.keys(idx.keys);
        const exists = this.documents.some((existing) => {
          return keyFields.every((k) => {
            const v1 = existing[k];
            const v2 = cloned[k];
            return v1 !== undefined && v1 !== null && v1 === v2;
          });
        });
        if (exists) {
          const err = new Error(`E11000 duplicate key error in collection ${this.name}`);
          err.code = 11000;
          throw err;
        }
      }
    }

    this.documents.push(cloned);
    return { acknowledged: true, insertedId: cloned._id };
  }

  async insertMany(docs) {
    this._checkReadOnly();
    const insertedIds = {};
    for (let i = 0; i < docs.length; i++) {
      const res = await this.insertOne(docs[i]);
      insertedIds[i] = res.insertedId;
    }
    return { acknowledged: true, insertedCount: docs.length, insertedIds };
  }

  _applyUpdate(doc, update) {
    if (update.$set) {
      for (const [k, v] of Object.entries(update.$set)) {
        if (k.includes('.')) {
          const parts = k.split('.');
          let curr = doc;
          for (let i = 0; i < parts.length - 1; i++) {
            if (!curr[parts[i]]) curr[parts[i]] = {};
            curr = curr[parts[i]];
          }
          curr[parts[parts.length - 1]] = v;
        } else {
          doc[k] = v;
        }
      }
    }
    if (update.$unset) {
      for (const k of Object.keys(update.$unset)) {
        if (k.includes('.')) {
          const parts = k.split('.');
          let curr = doc;
          for (let i = 0; i < parts.length - 1; i++) {
            if (!curr[parts[i]]) break;
            curr = curr[parts[i]];
          }
          if (curr) delete curr[parts[parts.length - 1]];
        } else {
          delete doc[k];
        }
      }
    }
    if (update.$inc) {
      for (const [k, v] of Object.entries(update.$inc)) {
        doc[k] = (doc[k] || 0) + Number(v);
      }
    }
    if (update.$push) {
      for (const [k, v] of Object.entries(update.$push)) {
        if (!Array.isArray(doc[k])) doc[k] = [];
        doc[k].push(v);
      }
    }
  }

  async replaceOne(query, replacement, options = {}) {
    this._checkReadOnly();
    let idx = this.documents.findIndex((d) => matchDocument(d, query));
    if (idx === -1) {
      if (options.upsert) {
        const newDoc = { ...(query.$or ? {} : query), ...replacement };
        await this.insertOne(newDoc);
        return { acknowledged: true, matchedCount: 0, modifiedCount: 0, upsertedCount: 1 };
      }
      return { acknowledged: true, matchedCount: 0, modifiedCount: 0 };
    }
    const oldId = this.documents[idx]._id;
    this.documents[idx] = { _id: oldId, ...replacement };
    return { acknowledged: true, matchedCount: 1, modifiedCount: 1 };
  }

  async replaceOne(query, replacement, options = {}) {
    this._checkReadOnly();
    let idx = this.documents.findIndex((d) => matchDocument(d, query));
    if (idx === -1) {
      if (options.upsert) {
        const newDoc = { ...(query.$or ? {} : query), ...replacement };
        await this.insertOne(newDoc);
        return { acknowledged: true, matchedCount: 0, modifiedCount: 0, upsertedCount: 1 };
      }
      return { acknowledged: true, matchedCount: 0, modifiedCount: 0 };
    }
    const oldId = this.documents[idx]._id;
    this.documents[idx] = { _id: oldId, ...replacement };
    return { acknowledged: true, matchedCount: 1, modifiedCount: 1 };
  }

  async updateOne(query, update, options = {}) {
    this._checkReadOnly();
    let matched = this.documents.find((d) => matchDocument(d, query));
    if (!matched && options.upsert) {
      const fallbackKey = query.candidateAppId || query.resultId || query.evaluationId || query.attemptId;
      if (fallbackKey) {
        matched = this.documents.find((d) =>
          d.candidateAppId === fallbackKey || d.resultId === fallbackKey || d.evaluationId === fallbackKey || d.attemptId === fallbackKey
        );
      }
    }
    if (!matched) {
      if (options.upsert) {
        const newDoc = { ...(query.$or ? {} : query) };
        this._applyUpdate(newDoc, update);
        await this.insertOne(newDoc);
        return { acknowledged: true, matchedCount: 0, modifiedCount: 1, upsertedCount: 1 };
      }
      return { acknowledged: true, matchedCount: 0, modifiedCount: 0 };
    }

    this._applyUpdate(matched, update);
    return { acknowledged: true, matchedCount: 1, modifiedCount: 1 };
  }

  async findOneAndUpdate(query, update, options = {}) {
    this._checkReadOnly();
    let matched = this.documents.find((d) => matchDocument(d, query));
    if (!matched) {
      if (options.upsert) {
        const newDoc = { ...(query.$or ? {} : query) };
        this._applyUpdate(newDoc, update);
        await this.insertOne(newDoc);
        return { value: newDoc };
      }
      return { value: null };
    }
    this._applyUpdate(matched, update);
    return { value: matched };
  }

  async updateMany(query, update, options = {}) {
    this._checkReadOnly();
    let matchedList = this.documents.filter((d) => matchDocument(d, query));
    if (matchedList.length === 0 && options.upsert) {
      return this.updateOne(query, update, options);
    }
    for (const doc of matchedList) {
      this._applyUpdate(doc, update);
    }
    return { acknowledged: true, matchedCount: matchedList.length, modifiedCount: matchedList.length };
  }

  async deleteOne(query) {
    this._checkReadOnly();
    const idx = this.documents.findIndex((d) => matchDocument(d, query));
    if (idx !== -1) {
      this.documents.splice(idx, 1);
      return { acknowledged: true, deletedCount: 1 };
    }
    return { acknowledged: true, deletedCount: 0 };
  }

  async deleteMany(query) {
    this._checkReadOnly();
    const before = this.documents.length;
    this.documents = this.documents.filter((d) => !matchDocument(d, query));
    return { acknowledged: true, deletedCount: before - this.documents.length };
  }

  async drop() {
    this._checkReadOnly();
    this.documents = [];
    return true;
  }
}

// ── Database Class ────────────────────────────────────────────────────────────

class MemoryDatabase {
  constructor(name) {
    this.databaseName = name;
    this.collections = new Map();
  }

  collection(name) {
    if (!this.collections.has(name)) {
      const isReadOnly = this.databaseName === 'phd_admission_system' && name === 'eligible_candidates';
      this.collections.set(name, new MemoryCollection(name, this.databaseName, isReadOnly));
    }
    return this.collections.get(name);
  }

  async listCollections(filter = {}) {
    const names = Array.from(this.collections.keys());
    let list = names.map((name) => ({ name }));
    if (filter.name) {
      list = list.filter((c) => c.name === filter.name);
    }
    return {
      toArray: async () => list,
    };
  }

  async createCollection(name) {
    return this.collection(name);
  }

  async command(cmd) {
    if (cmd && cmd.ping) return { ok: 1 };
    return { ok: 1 };
  }
}

// ── In-Memory Singleton Store & Seeder ─────────────────────────────────────────

let admissionDbInstance = null;
let poeRpDbInstance = null;
let disposableDbInstance = null;

function seedInitialData(admissionDb, poeDb) {
  // 1. Seed All 13 Department Candidates
  // Departments: IT, CSE, CS, ECE, EEE, ME, CHE, CE, ENG, MATH, PHY, CHEM, EIE
  const sampleCandidates = [
    {
      app_id: 'PHD20260001',
      dept_id: '26CE1001',
      name: 'R. Vigneshwar',
      mail_id: 'vigneshwar.ce@ptuniv.edu.in',
      phone_no: '9840112233',
      eligibility: 'ELIGIBLE',
      remarks: 'Gate qualified; documents verified',
      dept: 'Civil Engineering',
      dept_code: 'CE',
      pg_marks_20: 17.5,
    },
    {
      app_id: 'PHD20260002',
      dept_id: '26CE1002',
      name: 'S. Divya',
      mail_id: 'divya.ce@ptuniv.edu.in',
      phone_no: '9840112234',
      eligibility: 'ELIGIBLE',
      remarks: 'Eligible for entrance test',
      dept: 'Civil Engineering',
      dept_code: 'CE',
      pg_marks_20: 16.0,
    },
    {
      app_id: 'PHD20260003',
      dept_id: '26CSE1003',
      name: 'A. Muthu',
      mail_id: 'muthu.cse@ptuniv.edu.in',
      phone_no: '9840112235',
      eligibility: 'ELIGIBLE',
      remarks: 'UG & PG first class',
      dept: 'Computer Science and Engineering',
      dept_code: 'CSE',
      pg_marks_20: 18.0,
    },
    {
      app_id: 'PHD20260004',
      dept_id: '26IT1004',
      name: 'K. Balaji',
      mail_id: 'balaji.it@ptuniv.edu.in',
      phone_no: '9840112236',
      eligibility: 'ELIGIBLE',
      remarks: 'Eligible for written exam',
      dept: 'Information Technology',
      dept_code: 'IT',
      pg_marks_20: 17.0,
    },
    {
      app_id: 'PHD20260005',
      dept_id: '26CS1005',
      name: 'M. Priya',
      mail_id: 'priya.cs@ptuniv.edu.in',
      phone_no: '9840112237',
      eligibility: 'ELIGIBLE',
      remarks: 'Arts & Science verified',
      dept: 'Computer Science',
      dept_code: 'CS',
      pg_marks_20: 16.5,
    },
    {
      app_id: 'PHD20260006',
      dept_id: '26ECE1006',
      name: 'G. Suresh',
      mail_id: 'suresh.ece@ptuniv.edu.in',
      phone_no: '9840112238',
      eligibility: 'ELIGIBLE',
      remarks: 'Electronics verified',
      dept: 'Electronics and Communication Engineering',
      dept_code: 'ECE',
      pg_marks_20: 18.5,
    },
    {
      app_id: 'PHD20260007',
      dept_id: '26EEE1007',
      name: 'N. Radhika',
      mail_id: 'radhika.eee@ptuniv.edu.in',
      phone_no: '9840112239',
      eligibility: 'ELIGIBLE',
      remarks: 'Verified',
      dept: 'Electrical and Electronics Engineering',
      dept_code: 'EEE',
      pg_marks_20: 17.2,
    },
    {
      app_id: 'PHD20260008',
      dept_id: '26ME1008',
      name: 'T. Arun Kumar',
      mail_id: 'arunkumar.me@ptuniv.edu.in',
      phone_no: '9840112240',
      eligibility: 'ELIGIBLE',
      remarks: 'Mechanical candidate verified',
      dept: 'Mechanical Engineering',
      dept_code: 'ME',
      pg_marks_20: 16.8,
    },
    {
      app_id: 'PHD20260009',
      dept_id: '26CHE1009',
      name: 'L. Shalini',
      mail_id: 'shalini.che@ptuniv.edu.in',
      phone_no: '9840112241',
      eligibility: 'ELIGIBLE',
      remarks: 'Chemical verified',
      dept: 'Chemical Engineering',
      dept_code: 'CHE',
      pg_marks_20: 17.8,
    },
    {
      // Multi-department eligible candidate: CSE + IT
      app_id: 'PHD20260010',
      dept_id: '26CSE1010',
      name: 'V. Jayanthi',
      mail_id: 'jayanthi.multi@ptuniv.edu.in',
      phone_no: '9840112242',
      eligibility: 'ELIGIBLE',
      remarks: 'Multi-dept: CSE application',
      dept: 'Computer Science and Engineering',
      dept_code: 'CSE',
      pg_marks_20: 19.0,
    },
    {
      // Multi-department eligible candidate matching same app_id
      app_id: 'PHD20260010',
      dept_id: '26IT1010',
      name: 'V. Jayanthi',
      mail_id: 'jayanthi.multi@ptuniv.edu.in',
      phone_no: '9840112242',
      eligibility: 'ELIGIBLE',
      remarks: 'Multi-dept: IT application',
      dept: 'Information Technology',
      dept_code: 'IT',
      pg_marks_20: 19.0,
    },
    {
      app_id: 'PHD20260011',
      dept_id: '26ENG1011',
      name: 'H. Lawrence',
      mail_id: 'lawrence.eng@ptuniv.edu.in',
      phone_no: '9840112243',
      eligibility: 'ELIGIBLE',
      remarks: 'English verified',
      dept: 'English',
      dept_code: 'ENG',
      pg_marks_20: 18.0,
    },
    {
      app_id: 'PHD20260012',
      dept_id: '26MATH1012',
      name: 'P. Ramanujan',
      mail_id: 'ramanujan.mat@ptuniv.edu.in',
      phone_no: '9840112244',
      eligibility: 'ELIGIBLE',
      remarks: 'Mathematics verified',
      dept: 'Mathematics',
      dept_code: 'MATH',
      pg_marks_20: 19.5,
    },
    {
      app_id: 'PHD20260013',
      dept_id: '26PHY1013',
      name: 'C. V. Raman',
      mail_id: 'raman.phy@ptuniv.edu.in',
      phone_no: '9840112245',
      eligibility: 'ELIGIBLE',
      remarks: 'Physics verified',
      dept: 'Physics',
      dept_code: 'PHY',
      pg_marks_20: 19.0,
    },
    {
      app_id: 'PHD20260014',
      dept_id: '26CHEM1014',
      name: 'A. Ray',
      mail_id: 'ray.chem@ptuniv.edu.in',
      phone_no: '9840112246',
      eligibility: 'ELIGIBLE',
      remarks: 'Chemistry verified',
      dept: 'Chemistry',
      dept_code: 'CHEM',
      pg_marks_20: 17.5,
    },
    {
      app_id: 'PHD20260015',
      dept_id: '26EIE1015',
      name: 'B. Jagadish',
      mail_id: 'jagadish.eie@ptuniv.edu.in',
      phone_no: '9840112247',
      eligibility: 'ELIGIBLE',
      remarks: 'Instrumentation verified',
      dept: 'Electronics and Instrumentation Engineering',
      dept_code: 'EIE',
      pg_marks_20: 18.2,
    },
  ];

  // Populate phd_admission_system.eligible_candidates (strict read-only)
  const masterCol = admissionDb.collection('eligible_candidates');
  masterCol.documents = sampleCandidates.map((c, idx) => ({ ...c, _id: `ec_${idx + 1}` }));

  // Populate department-specific candidate eligibility collections in admissionDb
  // e.g. eligible_candidates_ce, eligible_candidates_cse, eligible_candidates_it, etc.
  for (const dept of DEPARTMENTS) {
    const colName = `eligible_candidates_${dept.shortName.toLowerCase()}`;
    const deptCandidates = sampleCandidates
      .filter((c) => c.dept_code.toUpperCase() === dept.shortName.toUpperCase())
      .map((c, idx) => ({ ...c, _id: `ec_${dept.shortName.toLowerCase()}_${idx + 1}` }));

    const col = admissionDb.collection(colName);
    col.documents = deptCandidates;
  }

  // 2. Pre-seed POE-RP Timetable
  const timetableCol = poeDb.collection('timetables');
  const timetableEntries = [
    {
      departmentId: 1,
      departmentName: 'Information Technology',
      departmentShortName: 'IT',
      date: '2026-10-31',
      displayDate: '31.10.2026',
      dayName: 'Saturday',
      slotLabel: 'Saturday FN',
      startTime: '10:00',
      endTime: '13:00',
      timeLabel: '10:00 AM – 01:00 PM',
      candidateCount: 2,
    },
    {
      departmentId: 2,
      departmentName: 'Computer Science and Engineering',
      departmentShortName: 'CSE',
      date: '2026-10-31',
      displayDate: '31.10.2026',
      dayName: 'Saturday',
      slotLabel: 'Saturday AN',
      startTime: '14:00',
      endTime: '17:00',
      timeLabel: '02:00 PM – 05:00 PM',
      candidateCount: 2,
    },
    {
      departmentId: 8,
      departmentName: 'Civil Engineering',
      departmentShortName: 'CE',
      date: '2026-11-01',
      displayDate: '01.11.2026',
      dayName: 'Sunday',
      slotLabel: 'Sunday FN',
      startTime: '10:00',
      endTime: '13:00',
      timeLabel: '10:00 AM – 01:00 PM',
      candidateCount: 2,
    },
    {
      departmentId: 6,
      departmentName: 'Mechanical Engineering',
      departmentShortName: 'ME',
      date: '2026-11-01',
      displayDate: '01.11.2026',
      dayName: 'Sunday',
      slotLabel: 'Sunday AN',
      startTime: '14:00',
      endTime: '17:00',
      timeLabel: '02:00 PM – 05:00 PM',
      candidateCount: 1,
    },
  ];

  timetableCol.documents = [
    {
      _id: 'tt_2026_27_v1',
      academicYear: '2026–27',
      examinationName: 'Ph.D. Entrance Examination',
      status: 'PUBLISHED',
      revision: 1,
      generatedAt: new Date('2026-10-20T10:00:00Z'),
      entries: timetableEntries,
    },
  ];

  // 3. Pre-seed Default Question Papers for each department
  const qpCol = poeDb.collection('question_papers');
  for (const dept of DEPARTMENTS) {
    const questions = [];
    // 50 Section A MCQs (1 mark each)
    const secAPool = ALL_SECTION_A_POOL.slice(0, 50);
    secAPool.forEach((q, idx) => {
      questions.push({
        id: idx + 1,
        questionNumber: idx + 1,
        section: 'SECTION_A',
        sectionName: 'English & Analytical Skills',
        marks: 1,
        questionText: q.questionText,
        options: q.options || ['Option A', 'Option B', 'Option C', 'Option D'],
        correctAnswer: q.correctAnswer || 'A',
      });
    });

    // 50 Section B MCQs (2 marks each)
    const secBPool = getDisciplineQuestionPool ? getDisciplineQuestionPool(dept.shortName) : [];
    const secBQuestions = secBPool.length >= 50 ? secBPool.slice(0, 50) : secBPool;
    while (secBQuestions.length < 50) {
      const idx = secBQuestions.length + 1;
      secBQuestions.push({
        id: 50 + idx,
        questionText: `${dept.name} Core Discipline MCQ Question ${idx}: Analysis of technical domain principles.`,
        options: ['Option A (Fundamental)', 'Option B (Derived)', 'Option C (Empirical)', 'Option D (Applied)'],
        correctAnswer: 'A',
      });
    }

    secBQuestions.forEach((q, idx) => {
      questions.push({
        id: 51 + idx,
        questionNumber: 51 + idx,
        section: 'SECTION_B',
        sectionName: 'Discipline-Specific',
        marks: 2,
        questionText: q.questionText,
        options: q.options || ['Option A', 'Option B', 'Option C', 'Option D'],
        correctAnswer: q.correctAnswer || 'A',
      });
    });

    qpCol.documents.push({
      _id: `qp_${dept.id}`,
      departmentId: dept.id,
      departmentName: dept.name,
      departmentShortName: dept.shortName,
      status: 'Ready',
      workflowState: 'FINALIZED',
      totalQuestions: 100,
      maxMarks: 150,
      version: 1,
      questions,
      updatedAt: new Date(),
    });
  }

  // 4. Pre-seed Portal Settings
  const settingsCol = poeDb.collection('portal_settings');
  settingsCol.documents = [
    {
      _id: 'global_settings',
      examSettings: {
        academicYear: '2026–27',
        examinationName: 'Ph.D. Entrance Examination',
        defaultDuration: '3 Hours',
        totalQuestions: 100,
        maxMarks: 150,
      },
      systemSettings: {
        academicYear: '2026–27',
        portalTitle: 'Ph.D. Entrance Examination Administration',
      },
      updatedAt: new Date(),
    },
  ];

  // 5. Pre-seed Cleared Candidates & Examination Results for all departments
  const clearedCandidatesSeed = sampleCandidates.map((c, idx) => {
    const scores = [108, 95, 120, 114, 102, 126, 99, 111, 105, 135, 92, 141, 132, 96, 117];
    const score150 = scores[idx % scores.length];
    const score30 = Number(((score150 / 150) * 30).toFixed(2));
    const pgMarks = c.pg_marks_20 || 17.5;
    const total50 = Number((score30 + pgMarks).toFixed(2));

    return {
      candidateAppId: c.app_id,
      app_id: c.app_id,
      candidateName: c.name,
      name: c.name,
      dept_id: c.dept_id,
      department: c.dept,
      departmentName: c.dept,
      dept_code: c.dept_code,
      departmentShortName: c.dept_code,
      departmentCode: c.dept_code,
      examinationScore150: score150,
      totalScore: score150,
      marksObtained: score150,
      convertedScore30: score30,
      exam_score: score30,
      pg_marks_20: pgMarks,
      pg_marks: pgMarks,
      totalMarks50: total50,
      total_marks: total50,
      isCleared: true,
      resultStatus: 'CLEARED',
      resultOutcome: 'Cleared',
      attendance: 'Present',
      attendanceStatus: 'ATTENDED',
      submissionStatus: 'Submitted',
      evaluationStatus: 'Verified',
      verificationStatus: 'Verified',
      percentage: Number(((score150 / 150) * 100).toFixed(2)),
      published: true,
      academicYear: '2026–27',
      examination: 'Ph.D. Entrance Examination',
      updatedAt: new Date(),
    };
  });

  const examResCol = poeDb.collection('examination_results');
  examResCol.documents = clearedCandidatesSeed.map((c, idx) => ({ ...c, _id: `res_${idx + 1}` }));

  const candEvalCol = poeDb.collection('candidate_evaluations');
  candEvalCol.documents = clearedCandidatesSeed.map((c, idx) => ({ ...c, _id: `eval_${idx + 1}` }));

  const writtenCol = poeDb.collection('candidates_wirtten');
  writtenCol.documents = clearedCandidatesSeed.map((c, idx) => ({ ...c, _id: `cw_${idx + 1}` }));

  const deptClearedCol = poeDb.collection('department_cleared_results');
  deptClearedCol.documents = clearedCandidatesSeed.map((c, idx) => ({ ...c, _id: `dcr_${idx + 1}` }));

  for (const dept of DEPARTMENTS) {
    const colName = `cleared_exam_can_${dept.shortName.toLowerCase()}`;
    const deptItems = clearedCandidatesSeed.filter(
      (c) => c.dept_code.toUpperCase() === dept.shortName.toUpperCase()
    );
    const dCol = poeDb.collection(colName);
    dCol.documents = deptItems.map((c, idx) => ({ ...c, _id: `cl_${dept.shortName.toLowerCase()}_${idx + 1}` }));
  }
}

function getMemoryAdmissionDb() {
  if (!admissionDbInstance) {
    admissionDbInstance = new MemoryDatabase('phd_admission_system');
  }
  return admissionDbInstance;
}

function getMemoryPoeRpDb() {
  if (!poeRpDbInstance) {
    poeRpDbInstance = new MemoryDatabase('poe_rp_db');
  }
  return poeRpDbInstance;
}

function getMemoryDisposableDb() {
  if (!disposableDbInstance) {
    disposableDbInstance = new MemoryDatabase('poe_rp_db_test_disposable');
  }
  return disposableDbInstance;
}

// Initialize seed data once
const admDb = getMemoryAdmissionDb();
const poeDb = getMemoryPoeRpDb();
seedInitialData(admDb, poeDb);

module.exports = {
  MemoryDatabase,
  MemoryCollection,
  MemoryCursor,
  getMemoryAdmissionDb,
  getMemoryPoeRpDb,
  getMemoryDisposableDb,
};
