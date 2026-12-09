const facultyIdentifiers = [
  { department: "IT", full_name: "Dr. V. Geetha", email: "vgeetha@ptuniv.edu.in" },
  { department: "IT", full_name: "Dr. S. Kanmani", email: "kanmani@ptuniv.edu.in" },
  { department: "IT", full_name: "Dr. M. Ezhilarasan", email: "mrezhil@ptuniv.edu.in" },
  { department: "IT", full_name: "Dr. V. Govindasamy", email: "vgopu@ptuniv.edu.in" },
  { department: "IT", full_name: "Dr. S. Saraswathi", email: "saraswathi@ptuniv.edu.in" },
  { department: "IT", full_name: "Dr. G. Santhi", email: "santhibaskaran@ptuniv.edu.in", aliases: ["Dr. Santhi Baskaran"] },
  { department: "IT", full_name: "Dr. P. Boobalan", email: "boobalanp@ptuniv.edu.in" },
  { department: "IT", full_name: "Dr. P. Maragathavalli", email: "marapriya@ptuniv.edu.in" },
  { department: "IT", full_name: "Dr. M. S. Anbarasi", email: "anbarasims@ptuniv.edu.in" },
  { department: "CSE", full_name: "Dr. E. Ilavarasan", email: "hod.cse@ptuniv.edu.in" },
  { department: "CSE", full_name: "Dr. E. Ilavarasan", email: "eilavarasan@ptuniv.edu.in" },
  { department: "CSE", full_name: "Dr. K. Vivekanandan", email: "k.vivekanandan@ptuniv.edu.in" },
  { department: "CSE", full_name: "Dr. N. Sreenath", email: "nsreenath@ptuniv.edu.in" },
  { department: "CSE", full_name: "Dr. R. Manoharan", email: "rmanoharan@ptuniv.edu.in" },
  { department: "CSE", full_name: "Dr. F. Sagayaraj Francis", email: "fsfrancis@ptuniv.edu.in" },
  { department: "CSE", full_name: "Dr. G. Zayaraz", email: "gzayaraz@ptuniv.edu.in" },
  { department: "CSE", full_name: "Dr. Ka. Selvaradjou", email: "selvaraj@ptuniv.edu.in" },
  { department: "CSE", full_name: "Dr. A. Amuthan", email: "amuthan@ptuniv.edu.in" },
  { department: "CSE", full_name: "Dr. M. Thirumaran", email: "thirumaran@ptuniv.edu.in" },
  { department: "CSE", full_name: "Dr. K. Sathiyamurthy", email: "sathiyamurthyk@ptuniv.edu.in" },
  { department: "CSE", full_name: "Dr. J. Kumaran @ Kumar", email: "kumaran@ptuniv.edu.in" },
  { department: "CSE", full_name: "Dr. V. Akila", email: "akila@ptuniv.edu.in", aliases: ["Dr. (Mrs.) V. Akila"] },
  { department: "CSE", full_name: "Dr. P. Salini", email: "salini@ptuniv.edu.in", aliases: ["Dr. (Mrs.) Salini P", "Dr. Salini P"] },
  { department: "CSE", full_name: "Dr. M. Thenmozhi", email: "thenmozhi@ptuniv.edu.in" },
  { department: "CSE", full_name: "Dr. N. Sivakumar", email: "sivakumar@ptuniv.edu.in" },
  { department: "CSE", full_name: "Dr. R. Sarala", email: "sarala@ptuniv.edu.in" },
  { department: "CSE", full_name: "Dr. S. Lakshmana Pandian", email: "lpandian@ptuniv.edu.in" },
  { department: "CSE", full_name: "Dr. (Mrs.) R. Kalpana", email: "rkalpana@ptuniv.edu.in" },
  { department: "ECE", full_name: "Dr. K. Kumar", email: "hod.ece@ptuniv.edu.in" },
  { department: "ECE", full_name: "Dr. K. Kumar", email: "kkumar@ptuniv.edu.in" },
  { department: "ECE", full_name: "Dr. G. Nagarajan", email: "nagarajanpec@ptuniv.edu.in" },
  { department: "ECE", full_name: "Dr. R. Gunasundari", email: "gunasundari@ptuniv.edu.in" },
  { department: "ECE", full_name: "Dr. M. Tamilarasi", email: "tamilarasi@ptuniv.edu.in" },
  { department: "ECE", full_name: "Dr. Gnanou Florence Sudha", email: "florence@ptuniv.edu.in" },
  { department: "ECE", full_name: "Dr. D. Saraswady", email: "saraswady@ptuniv.edu.in" },
  { department: "ECE", full_name: "Dr. L. Nithyanandan", email: "nithyanandan@ptuniv.edu.in" },
  { department: "ECE", full_name: "Dr. P. Samundiswary", email: "samundiswary_p@ptuniv.edu.in" },
  { department: "ECE", full_name: "Dr. S. Tamilselvan", email: "tamilselvan@ptuniv.edu.in" },
  { department: "ECE", full_name: "Dr. A. V. Ananthalakshmi", email: "ananthalakshmi@ptuniv.edu.in" },
  { department: "ECE", full_name: "Dr. M. Thachayani", email: "mthachayani@ptuniv.edu.in" },
  { department: "ECE", full_name: "Dr. V. Saminadan", email: "saminadan@ptuniv.edu.in" },
  { department: "ECE", full_name: "Dr. K. Jayanthi", email: "jayanthi@ptuniv.edu.in" },
  { department: "EEE", full_name: "Dr. M. Sudhakaran", email: "sudhakaran@ptuniv.edu.in" },
  { department: "EEE", full_name: "Dr. R. Gnanadass", email: "gnanadass@ptuniv.edu.in" },
  { department: "EEE", full_name: "Dr. S. Rajagopal", email: "rajagopal@ptuniv.edu.in" },
  { department: "EEE", full_name: "Dr. N. P. Subramaniam", email: "npsubbu@ptuniv.edu.in" },
  { department: "EEE", full_name: "Dr. R. Rajathy", email: "rajathy@ptuniv.edu.in" },
  { department: "EEE", full_name: "Dr. A. Geetha", email: "geetha.a@ptuniv.edu.in" },
  { department: "EEE", full_name: "Dr. B. Geethalakshmi", email: "geethalakshmi@ptuniv.edu.in", aliases: ["Dr. B. Geetha Lakshmi"] },
  { department: "EEE", full_name: "Dr. P. Ajay-D-Vimalraj", email: "ajayvimalraj@ptuniv.edu.in", aliases: ["Dr. P. Ajay-D-Vimal Raj"] },
  { department: "EEE", full_name: "Dr. G. K. Srimathi", email: "srimathi@ptuniv.edu.in" },
  { department: "EEE", full_name: "Dr. K. Elanseralathan", email: "elanseralathan@ptuniv.edu.in" },
  { department: "EEE", full_name: "Dr. S. Jeevananthan", email: "jeevananthan@ptuniv.edu.in" },
  { department: "EEE", full_name: "Dr. B. Mahesh Kumar", email: "maheshkumar@ptuniv.edu.in" },
  { department: "EIE", full_name: "Dr. P. Ramesh Babu", email: "prameshbabu@ptuniv.edu.in" },
  { department: "EIE", full_name: "Dr. S. Mourougapragash", email: "smpragash@ptuniv.edu.in" },
  { department: "EIE", full_name: "Dr. B. Hemalatha", email: "hemalatha@ptuniv.edu.in" },
  { department: "EIE", full_name: "Dr. M. Amirthavalli", email: "amirthavalli@ptuniv.edu.in", aliases: ["Mrs. M. Amirthavalli"] },
  { department: "EIE", full_name: "Dr. R. Sundaramurthy", email: "sundaramurthy@ptuniv.edu.in" },
  { department: "EIE", full_name: "Dr. M. S. Giridhar", email: "giridhar@ptuniv.edu.in" },
  { department: "EIE", full_name: "Dr. V. V. Alamelu", email: "alamelu@ptuniv.edu.in" },
  { department: "EIE", full_name: "Dr. S. C. V. S. Subhash", email: "subhash@ptuniv.edu.in" },
  { department: "EIE", full_name: "Dr. D. Kanimozhi", email: "kanimozhi@ptuniv.edu.in" },
  { department: "CHEMICAL", full_name: "Dr. G. Chandrasekhar", email: "chandrasekhar@ptuniv.edu.in" },
  { department: "CHEMICAL", full_name: "Dr. G. Srinivasan", email: "srinivasan@ptuniv.edu.in" },
  { department: "CHEMICAL", full_name: "Dr. R. Sridar", email: "sridar@ptuniv.edu.in" },
  { department: "CHEMICAL", full_name: "Dr. K. Priya", email: "priya@ptuniv.edu.in" },
  { department: "CHEMICAL", full_name: "Dr. T. Pallavhee", email: "pallavhee@ptuniv.edu.in" },
  { department: "CHEMICAL", full_name: "Ms. S. Usha", email: "usha.s@ptuniv.edu.in" },
  { department: "CIVIL", full_name: "Dr. G. Gerald Moses", email: "ggeraldmoses@ptuniv.edu.in" },
  { department: "CIVIL", full_name: "Dr. V. Prabakaran", email: "vprabak@ptuniv.edu.in", aliases: ["Mr. V. Prabakaran"] },
  { department: "CIVIL", full_name: "Dr. K. Srinivasan", email: "srinivasan.ce@ptuniv.edu.in" },
  { department: "CIVIL", full_name: "Dr. B. Vidivelli", email: "vidivelli@ptuniv.edu.in" },
  { department: "CIVIL", full_name: "Dr. S. Kothandaraman", email: "kothandaraman@ptuniv.edu.in" },
  { department: "CIVIL", full_name: "Dr. A. Anandkumar", email: "anandkumar@ptuniv.edu.in" },
  { department: "CIVIL", full_name: "Dr. R. Sundararajan", email: "sundararajan@ptuniv.edu.in" },
  { department: "CIVIL", full_name: "Dr. T. Meenambal", email: "meenambal@ptuniv.edu.in" },
  { department: "CIVIL", full_name: "Dr. P. Purusothaman", email: "purusothaman@ptuniv.edu.in" },
  { department: "CIVIL", full_name: "Dr. S. Govindarajan", email: "govindarajan@ptuniv.edu.in" },
  { department: "CIVIL", full_name: "Dr. M. Vasugi", email: "vasugi@ptuniv.edu.in" },
  { department: "MECHANICAL", full_name: "Dr. S. Kumanan", email: "kumanan@ptuniv.edu.in" },
  { department: "MECHANICAL", full_name: "Dr. N. Alagappan", email: "alagappan@ptuniv.edu.in" },
  { department: "MECHANICAL", full_name: "Dr. S. Venugopal", email: "venugopal@ptuniv.edu.in" },
  { department: "MECHANICAL", full_name: "Dr. P. K. Palani", email: "pkpalani@ptuniv.edu.in" },
  { department: "MECHANICAL", full_name: "Dr. A. Sreekanth", email: "sreekanth@ptuniv.edu.in" },
  { department: "MECHANICAL", full_name: "Dr. K. C. Suresh", email: "suresh@ptuniv.edu.in" },
  { department: "MECHANICAL", full_name: "Dr. V. Arulmurugan", email: "arulmurugan@ptuniv.edu.in" },
  { department: "MECHANICAL", full_name: "Dr. S. Pugazhenthi", email: "pugazhenthi@ptuniv.edu.in" },
  { department: "MECHANICAL", full_name: "Dr. R. Vijayan", email: "vijayan@ptuniv.edu.in" },
  { department: "MECHANICAL", full_name: "Dr. G. Suresh", email: "suresh.g@ptuniv.edu.in" },
  { department: "MECHANICAL", full_name: "Dr. M. Danesh", email: "danesh@ptuniv.edu.in" },
  { department: "MECHANICAL", full_name: "Dr. K. Mahadevan", email: "mahadevan@ptuniv.edu.in" },
  { department: "MECHATRONICS", full_name: "Dr. R. Elansezhian", email: "hodmechatronics@ptuniv.edu.in" },
  { department: "MECHATRONICS", full_name: "Dr. R. Elansezhian", email: "elansezhian@ptuniv.edu.in" },
  { department: "MECHANICAL", full_name: "Dr. Auro Ashish Saha", email: "auroashish@ptuniv.edu.in" },
  { department: "MECHANICAL", full_name: "Dr. S. A. Sundaresan", email: "sundaresan@ptuniv.edu.in" },
  { department: "EIE", full_name: "Dr. R. Ananda Natarajan", email: "anandanatarajan@ptuniv.edu.in" },
  { department: "EIE", full_name: "Dr. P. Thirusakthimurugan", email: "thirusakthimurugan@ptuniv.edu.in", aliases: ["Dr. Thirusakthi Murugan"] },
  { department: "ECE", full_name: "Dr. M. Thachayani", email: "mthachayani@ptuniv.edu.in" },
  { department: "ECE", full_name: "Dr. K. Jayanthi", email: "jayanthi@ptuniv.edu.in" },
  { department: "ECE", full_name: "Dr. E. Srinivasan", email: "esrinivasan@ptuniv.edu.in" },
  { department: "ECE", full_name: "Dr. S. Batmavady", email: "s_batmavady@ptuniv.edu.in" },
  { department: "ECE", full_name: "Dr. G. Sivaradje", email: "shivaradje@ptuniv.edu.in", aliases: ["Dr. Sivaradje G"] },
  { department: "ECE", full_name: "Dr. G. Sivaradje", email: "registrar@ptuniv.edu.in", aliases: ["Dr. Sivaradje G"] },
  { department: "EEE", full_name: "Dr. C. Christopher Asir Rajan", email: "asir@ptuniv.edu.in" },
  { department: "EEE", full_name: "Dr. K. Rajambal", email: "rajambalk@ptuniv.edu.in" },
  { department: "EEE", full_name: "Dr. G. Ravi", email: "ravig@ptuniv.edu.in" },
  { department: "EEE", full_name: "Dr. M. Arounassalame", email: "arun@ptuniv.edu.in" },
  { department: "EEE", full_name: "Dr. K. Ramakrishnan", email: "ramakrishnan@ptuniv.edu.in" },
  { department: "EIE", full_name: "Dr. S. Rajendiran", email: "eieraja@ptuniv.edu.in" },
  { department: "EIE", full_name: "Dr. S. Rajendiran", email: "hod.eie@ptuniv.edu.in" },
  { department: "EIE", full_name: "Dr. B. Hema Kumar", email: "hemakumarbe@ptuniv.edu.in" },
  { department: "EIE", full_name: "Dr. D. Sindhanaiselvi", email: "sindhanaiselvi@ptuniv.edu.in" },
  { department: "MECHANICAL", full_name: "Dr. T. Senthilvelan", email: "senthilvelan@ptuniv.edu.in" },
  { department: "MECHANICAL", full_name: "Dr. M. Pugazhvadivu", email: "pv@ptuniv.edu.in", aliases: ["Dr. Pugazhvadivu M."] },
  { department: "MECHANICAL", full_name: "Dr. N. Alagumurthi", email: "alagumurthi@ptuniv.edu.in" },
  { department: "MECHANICAL", full_name: "Dr. P. Mathiazhagan", email: "pmathi@ptuniv.edu.in" },
  { department: "MECHANICAL", full_name: "Dr. B. Prabu", email: "prabu@ptuniv.edu.in" },
  { department: "MECHANICAL", full_name: "Dr. N. Rathinam", email: "rathinam_80@ptuniv.edu.in" },
  { department: "MECHANICAL", full_name: "Dr. L. Kumararaja", email: "lakurajaa@ptuniv.edu.in" },
  { department: "CIVIL", full_name: "Dr. G. Ramakrishna", email: "gramakrishna@ptuniv.edu.in" },
  { department: "CIVIL", full_name: "Dr. G. Ramakrishna", email: "hod.civil@ptuniv.edu.in" },
  { department: "CIVIL", full_name: "Dr. R. Saravanane", email: "rsaravanane@ptuniv.edu.in" },
  { department: "CIVIL", full_name: "Dr. V. Murugaiyan", email: "vmurugaiyan@ptuniv.edu.in" },
  { department: "CIVIL", full_name: "Dr. S. Govindaradjane", email: "sg@ptuniv.edu.in" },
  { department: "CIVIL", full_name: "Dr. G. Vijayakumar", email: "gvk@ptuniv.edu.in" },
  { department: "CIVIL", full_name: "Dr. S. Palanivel", email: "spalanivel@ptuniv.edu.in" },
  { department: "CIVIL", full_name: "Dr. S. Eswari", email: "eswaripec@ptuniv.edu.in" },
  { department: "CIVIL", full_name: "Dr. P. Revathi", email: "revathi@ptuniv.edu.in" },
  { department: "CIVIL", full_name: "Dr. A. Muthadhi", email: "muthadhi@ptuniv.edu.in" }
];

function normalizeFacultyName(name) {
  return String(name || "")
    .toLowerCase()
    .replace(/\b(dr|mrs|mr|ms|professor|associate|assistant)\b/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function findFacultyByEmail(email) {
  const normalizedEmail = String(email || "").trim().toLowerCase();
  return facultyIdentifiers.filter(
    (faculty) => faculty.email.toLowerCase() === normalizedEmail
  );
}

function findFacultyIdentifiersByDepartment(department) {
  const normalizedDepartment = String(department || "").trim().toUpperCase();
  const seenEmails = new Set();
  return facultyIdentifiers.filter((faculty) => {
    const email = faculty.email.trim().toLowerCase();
    if (
      faculty.department.trim().toUpperCase() !== normalizedDepartment ||
      seenEmails.has(email)
    ) {
      return false;
    }
    seenEmails.add(email);
    return true;
  });
}

function findFacultyEmailsByName(name) {
  const normalizedName = normalizeFacultyName(name);
  return facultyIdentifiers
    .filter((faculty) =>
      [faculty.full_name, ...(faculty.aliases || [])].some(
        (candidate) => normalizeFacultyName(candidate) === normalizedName
      )
    )
    .map((faculty) => faculty.email);
}

function findFacultyNamesByEmail(email) {
  const normalizedEmail = String(email || "").trim().toLowerCase();
  return facultyIdentifiers
    .filter((faculty) => faculty.email.toLowerCase() === normalizedEmail)
    .flatMap((faculty) => [faculty.full_name, ...(faculty.aliases || [])]);
}

module.exports = {
  facultyIdentifiers,
  findFacultyByEmail,
  findFacultyIdentifiersByDepartment,
  findFacultyEmailsByName,
  findFacultyNamesByEmail,
  normalizeFacultyName
};
