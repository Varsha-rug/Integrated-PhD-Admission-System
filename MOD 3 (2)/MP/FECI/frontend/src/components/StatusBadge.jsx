import React from "react";

export function EligibilityBadge({ status }) {
  const cls =
    status === "Eligible"     ? "badge-eligible" :
    status === "Not Eligible" ? "badge-not-eligible" :
                                "badge-pending";
  const dot =
    status === "Eligible"     ? "●" :
    status === "Not Eligible" ? "●" :
                                "●";
  return (
    <span className={`badge ${cls}`}>
      {dot} {status}
    </span>
  );
}

export function InterviewBadge({ status }) {
  const cls =
    status === "Selected"     ? "badge-selected" :
    status === "Not Selected" ? "badge-not-selected" :
                                "badge-pending";
  return (
    <span className={`badge ${cls}`}>
      {status}
    </span>
  );
}

export function CategoryBadge({ category }) {
  const catMap = {
    CSE:          "badge-cat-cse",
    CS:           "badge-cat-cs",
    IT:           "badge-cat-it",
    ECE:          "badge-cat-ece",
    EEE:          "badge-cat-eee",
    Chemical:     "badge-cat-chem",
    Civil:        "badge-cat-civil",
    Mechanical:   "badge-cat-mech",
    Mechatronics: "badge-cat-mecha",
  };
  return (
    <span className={`badge ${catMap[category] || "badge-cat-default"}`}>
      {category}
    </span>
  );
}

export const DepartmentBadge = CategoryBadge;

export function CasteBadge({ caste }) {
  if (!caste) {
    return <span className="badge" style={{ color: "var(--text-muted)" }}>—</span>;
  }
  const casteMap = {
    OBC:     "badge-caste-obc",
    MBC:     "badge-caste-mbc",
    "SC/ST": "badge-caste-scst",
    GENERAL: "badge-caste-general",
    EWS:     "badge-caste-ews",
    Other:   "badge-caste-other",
  };
  return (
    <span className={`badge ${casteMap[caste] || "badge-caste-general"}`}>
      {caste}
    </span>
  );
}

export function GenderBadge({ gender }) {
  if (!gender) {
    return <span className="badge" style={{ color: "var(--text-muted)" }}>—</span>;
  }
  const isFemale = gender === "Female" || gender === "2";
  return (
    <span className={`badge ${isFemale ? "badge-gender-female" : "badge-gender-male"}`}>
      {isFemale ? "Female" : "Male"}
    </span>
  );
}
