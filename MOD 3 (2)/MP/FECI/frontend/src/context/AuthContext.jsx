import React, { createContext, useContext, useState, useEffect } from "react";



export const ROLES_CONFIG = [

  {

    id: "qe_internal_1",

    num: "1",

    title: "QE Internal Expert Member 1",

    shortTitle: "QE Internal Expert 1",

    category: "Internal Expert",

    sheetKey: "pm1",

    isGlobal: false,

    icon: "🛡️",

    description: "Internal expert examiner evaluating departmental candidate rubric criteria.",

  },

  {

    id: "qe_internal_2",

    num: "2",

    title: "QE Internal Expert Member 2",

    shortTitle: "QE Internal Expert 2",

    category: "Internal Expert",

    sheetKey: "pm2",

    isGlobal: false,

    icon: "🛡️",

    description: "Internal expert examiner evaluating departmental candidate rubric criteria.",

  },

  {

    id: "qe_external_1",

    num: "3",

    title: "QE External Expert Member 1",

    shortTitle: "QE External Expert 1",

    category: "External Expert",

    sheetKey: "researchDirector",

    isGlobal: false,

    icon: "🌐",

    description: "External subject expert assessing research domain depth and viva defense.",

  },

  {

    id: "qe_external_2",

    num: "4",

    title: "QE External Expert Member 2",

    shortTitle: "QE External Expert 2",

    category: "External Expert",

    sheetKey: "associateDean",

    isGlobal: false,

    icon: "🌐",

    description: "External subject expert assessing research inquisitiveness and defense.",

  },

  {

    id: "hod",

    num: "5",

    title: "HOD",

    shortTitle: "HOD",

    category: "Department Head",

    sheetKey: "hod",

    isGlobal: false,

    icon: "🏛️",

    description: "Department head supervising candidate scrutiny, attendance, interview scores, and selection.",

  },

  {
    id: "research_director",
    num: "6",
    title: "Research Director",
    shortTitle: "Research Director",
    category: "University Directorate",
    sheetKey: "director",
    isGlobal: true,
    icon: "🎓",
    description: "Project-wide portal with oversight across all departments, candidate evaluations, marks, rankings, and final results.",
  },
  {
    id: "rd",
    num: "7",
    title: "RD",
    shortTitle: "RD",
    category: "University Directorate",
    sheetKey: null,
    isGlobal: true,
    icon: "📊",
    description: "Dedicated RD login with direct access to the RD Dashboard and university analytics.",
  },

];



export const DEPARTMENTS = [

  "CSE",

  "CS",

  "IT",

  "ECE",

  "EEE",

  "Chemical",

  "Civil",

  "Mechanical",

  "Mechatronics",

  "PHY",

  "ENG",

  "EI",

];



export const DEPARTMENT_NAMES = {

  CSE: "Computer Science and Engineering",

  CS: "Computer Science",

  IT: "Information Technology",

  ECE: "Electronics and Communication Engineering",

  EEE: "Electrical and Electronics Engineering",

  Chemical: "Chemical Engineering",

  Civil: "Civil Engineering",

  CE: "Civil Engineering",

  CIV: "Civil Engineering",

  Mechanical: "Mechanical Engineering",

  ME: "Mechanical Engineering",

  MEC: "Mechanical Engineering",

  Mechatronics: "Mechatronics Engineering",

  PHY: "Physics",

  ENG: "English",

  EI: "Electronics and Instrumentation",

};



export function getExpectedCredentials(roleId, department = "CSE") {

  const d = (department || "cse").toLowerCase();

  switch (roleId) {

    case "rd":
      return { username: "rd", password: "RD@123" };
    case "research_director":
      return { username: "director", password: "Director@123" };

    case "hod":

      return { username: `hod_${d}`, password: `HOD@${d}` };

    case "qe_internal_1":

      return { username: `qe_int1_${d}`, password: `QE1@${d}` };

    case "qe_internal_2":

      return { username: `qe_int2_${d}`, password: `QE2@${d}` };

    case "qe_external_1":

      return { username: `qe_ext1_${d}`, password: `EXT1@${d}` };

    case "qe_external_2":

      return { username: `qe_ext2_${d}`, password: `EXT2@${d}` };

    default:

      return { username: "user", password: "password" };

  }

}



export function validateCredentials(roleId, department, username, password) {

  const u = (username || "").trim().toLowerCase();

  const p = (password || "").trim();

  const d = (department || "").trim().toLowerCase();



  // Universal emergency admin password

  if (p === "ptu@2026") return true;



  if (roleId === "rd") {
    const validU = ["rd", "rd@ptu.edu.in", "director"];
    const validP = ["RD@123", "rd123", "Director@123", "ptu@2026"];
    return validU.includes(u) && validP.includes(p);
  }

  if (roleId === "research_director") {
    const validU = ["director", "research_director", "director@ptu.edu.in"];
    const validP = ["Director@123", "Director@PTU", "director123", "Director123", "director@123", "ptu@2026"];
    return validU.includes(u) && validP.includes(p);
  }



  if (!department || department === "All") {

    return false;

  }



  if (roleId === "hod") {

    const validU = [`hod_${d}`, `hod_${department.trim().toLowerCase()}`, `hod.${d}@ptu.edu.in`, "hod"];

    const validP = [`HOD@${d}`, `HOD@${department.trim().toUpperCase()}`, `Hod@${d}123`, `hod@${d}`, "HOD@123"];

    return validU.includes(u) && validP.includes(p);

  }



  if (roleId === "qe_internal_1") {

    const validU = [`qe_int1_${d}`, `qe1_int_{d}`, `qe1_${d}`, "qe_int1"];

    const validP = [`QE1@${d}`, `QE1@${department.trim().toUpperCase()}`, `Internal1@${d}`, `qe1@${d}`, "QE1@123"];

    return validU.includes(u) && validP.includes(p);

  }



  if (roleId === "qe_internal_2") {

    const validU = [`qe_int2_${d}`, `qe2_int_{d}`, `qe2_${d}`, "qe_int2"];

    const validP = [`QE2@${d}`, `QE2@${department.trim().toUpperCase()}`, `Internal2@${d}`, `qe2@${d}`, "QE2@123"];

    return validU.includes(u) && validP.includes(p);

  }



  if (roleId === "qe_external_1") {

    const validU = [`qe_ext1_${d}`, `qe1_ext_${d}`, `ext1_${d}`, "qe_ext1"];

    const validP = [`EXT1@${d}`, `EXT1@${department.trim().toUpperCase()}`, `External1@${d}`, `ext1@${d}`, "EXT1@123"];

    return validU.includes(u) && validP.includes(p);

  }



  if (roleId === "qe_external_2") {

    const validU = [`qe_ext2_${d}`, `qe2_ext_${d}`, `ext2_${d}`, "qe_ext2"];

    const validP = [`EXT2@${d}`, `EXT2@${department.trim().toUpperCase()}`, `External2@${d}`, `ext2@${d}`, "EXT2@123"];

    return validU.includes(u) && validP.includes(p);

  }



  return false;

}



const AuthContext = createContext(null);



export function AuthProvider({ children }) {

  const [user, setUser] = useState(() => {

    try {

      const saved = localStorage.getItem("feci_auth_user");

      return saved ? JSON.parse(saved) : null;

    } catch {

      return null;

    }

  });



  const login = (roleId, department = "All", username = "", password = "") => {

    const roleMeta = ROLES_CONFIG.find((r) => r.id === roleId || (roleId === "rd" && r.id === "research_director"));

    if (!roleMeta) {

      throw new Error(`Invalid member role: ${roleId}`);

    }



    const dept = roleMeta.isGlobal ? "All" : department;

    if (!roleMeta.isGlobal && (!dept || dept === "All")) {

      throw new Error(`Please select an academic department for ${roleMeta.title}.`);

    }



    // Validate credentials

    const isValid = validateCredentials(roleId, dept, username, password);

    if (!isValid) {

      const exp = getExpectedCredentials(roleId, dept);

      const scopeLabel = roleMeta.isGlobal ? "" : ` (${dept})`;

      throw new Error(

        `Invalid credentials for ${roleMeta.title}${scopeLabel}. Expected Username: "${exp.username}" and Password: "${exp.password}".`

      );

    }



    const deptName = roleMeta.isGlobal

      ? "All University Departments"

      : (DEPARTMENT_NAMES[dept] || `${dept} Department`);



    const userObj = {

      role: roleId,

      roleTitle: roleMeta.title,

      shortTitle: roleMeta.shortTitle,

      category: roleMeta.category,

      icon: roleMeta.icon,

      isGlobal: roleMeta.isGlobal,

      sheetKey: roleMeta.sheetKey,

      department: dept,

      departmentName: deptName,

      username: (username || "").trim() || (roleMeta.isGlobal ? "director" : `${roleId}_${dept.toLowerCase()}`),

      loginTime: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),

    };



    localStorage.setItem("feci_auth_user", JSON.stringify(userObj));

    setUser(userObj);

    return userObj;

  };



  const loginWithSSO = (userObj) => {
    localStorage.setItem("feci_auth_user", JSON.stringify(userObj));
    setUser(userObj);
    return userObj;
  };

  const logout = () => {

    localStorage.removeItem("feci_auth_user");

    setUser(null);

  };



  const isRD = user?.role === "rd";
  const isResearchDirector = user?.role === "research_director";

  const isHOD = user?.role === "hod";

  const isExpertMember = [

    "qe_internal_1",

    "qe_internal_2",

    "qe_external_1",

    "qe_external_2",

    "hod",

  ].includes(user?.role);



  return (

    <AuthContext.Provider

      value={{

        user,

        isAuthenticated: !!user,

        login,

        loginWithSSO,

        logout,

        isResearchDirector,
        isRD,
        isHOD,

        isExpertMember,

        userDept: user?.department || "All",

        sheetKey: user?.sheetKey || null,

        getExpectedCredentials,

        validateCredentials,

      }}

    >

      {children}

    </AuthContext.Provider>

  );

}



export function useAuth() {

  const context = useContext(AuthContext);

  if (!context) {

    throw new Error("useAuth must be used within an AuthProvider");

  }

  return context;

}

