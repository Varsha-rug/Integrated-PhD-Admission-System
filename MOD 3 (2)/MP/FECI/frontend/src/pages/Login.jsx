import React, { useState, useEffect } from "react";

import { useNavigate } from "react-router-dom";

import { useAuth, ROLES_CONFIG, DEPARTMENTS, DEPARTMENT_NAMES } from "../context/AuthContext";



export default function Login() {

  const navigate = useNavigate();

  const { login } = useAuth();



  const [selectedRole, setSelectedRole] = useState("qe_internal_1");

  const [selectedDept, setSelectedDept] = useState("CSE");

  const [username, setUsername] = useState("");

  const [password, setPassword] = useState("");

  const [errorMsg, setErrorMsg] = useState("");

  const [isSubmitting, setIsSubmitting] = useState(false);

  // Reset submitting state whenever the Login page mounts (e.g. after logout)
  useEffect(() => {
    setIsSubmitting(false);
    setErrorMsg("");
    setUsername("");
    setPassword("");
    setSelectedRole("qe_internal_1");
    setSelectedDept("CSE");
  }, []);



  // The Research Director role should not require department selection

  const isNoDept = selectedRole === "research_director" || selectedRole === "rd";



  const handleRoleChange = (e) => {

    const role = e.target.value;

    setSelectedRole(role);

    setErrorMsg("");

    if (role === "research_director" || role === "rd") {

      setSelectedDept("All");

    } else if (!selectedDept || selectedDept === "All") {

      setSelectedDept("CSE");

    }

  };



  const handleLoginSubmit = (e) => {

    if (e) e.preventDefault();

    setErrorMsg("");



    if (!selectedRole) {

      setErrorMsg("Please select a role from the dropdown.");

      return;

    }



    if (!isNoDept && (!selectedDept || selectedDept === "All")) {

      setErrorMsg("Please select an academic department.");

      return;

    }



    if (!username.trim()) {

      setErrorMsg("Please enter your username.");

      return;

    }



    if (!password.trim()) {

      setErrorMsg("Please enter your password.");

      return;

    }



    setIsSubmitting(true);

    try {

      login(selectedRole, isNoDept ? "All" : selectedDept, username, password);

      setIsSubmitting(false);

      if (selectedRole === "rd") {
        navigate("/rd-dashboard");
      } else if (selectedRole === "research_director") {
        navigate("/candidates");
      } else {
        navigate("/interviews");
      }

    } catch (err) {

      setErrorMsg(err.message || "Invalid credentials.");

      setIsSubmitting(false);

    }

  };



  return (

    <div style={{

      minHeight: "100vh",

      background: "linear-gradient(135deg, #071E54 0%, #0F378A 50%, #1A4EB8 100%)",

      display: "flex",

      alignItems: "center",

      justifyContent: "center",

      padding: "24px 16px",

      fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",

    }}>

      <div style={{

        width: "100%",

        maxWidth: 520,

        background: "#FFFFFF",

        borderRadius: 16,

        boxShadow: "0 20px 50px rgba(7, 30, 84, 0.35)",

        overflow: "hidden",

      }}>

        {/* University Header Banner */}

        <div style={{

          background: "linear-gradient(90deg, #0A2F7A 0%, #1742B8 100%)",

          color: "#FFFFFF",

          padding: "24px 28px",

          borderBottom: "4px solid #F59E0B",

          textAlign: "center",

        }}>

          <div style={{

            width: 54,

            height: 54,

            borderRadius: 12,

            background: "rgba(255, 255, 255, 0.15)",

            border: "2px solid rgba(255, 255, 255, 0.3)",

            display: "inline-flex",

            alignItems: "center",

            justifyContent: "center",

            fontSize: "1.8rem",

            marginBottom: 10,

          }}>

            🏛️

          </div>

          <div style={{ fontSize: "0.76rem", textTransform: "uppercase", letterSpacing: "1px", color: "#FDE68A", fontWeight: 700 }}>

            Puducherry Technological University

          </div>

          <h1 style={{ margin: "4px 0 0 0", fontSize: "1.3rem", fontWeight: 800, color: "#FFFFFF" }}>

            PhD Admissions Evaluation Portal

          </h1>

          <p style={{ margin: "4px 0 0 0", fontSize: "0.82rem", color: "#E0E7FF" }}>

            Institutional Role-Based Login

          </p>

        </div>



        {/* Main Form Body */}

        <div style={{ padding: "28px 28px 32px 28px" }}>

          <form onSubmit={handleLoginSubmit}>

            {/* 1. First Dropdown: Role Selection */}

            <div style={{ marginBottom: 18 }}>

              <label style={{ display: "block", fontSize: "0.85rem", fontWeight: 700, color: "#1E293B", marginBottom: 6 }}>

                Select Role <span style={{ color: "#DC2626" }}>*</span>

              </label>

              <select

                value={selectedRole}

                onChange={handleRoleChange}

                style={{

                  width: "100%",

                  padding: "10px 14px",

                  borderRadius: 8,

                  border: "1.5px solid #CBD5E1",

                  fontSize: "0.92rem",

                  fontWeight: 600,

                  color: "#0F172A",

                  background: "#FFFFFF",

                  outline: "none",

                  cursor: "pointer",

                }}

              >

                <option value="qe_internal_1">QE Internal Expert Member 1</option>
                <option value="qe_internal_2">QE Internal Expert Member 2</option>
                <option value="qe_external_1">QE External Expert Member 1</option>
                <option value="qe_external_2">QE External Expert Member 2</option>
                <option value="hod">HOD</option>
                <option value="research_director">Research Director</option>
                <option value="rd">RD</option>

              </select>

            </div>



            {/* 2. Second Dropdown: Department Selection (only for first 5 roles) */}

            {!isNoDept && (

              <div style={{ marginBottom: 18 }}>

                <label style={{ display: "block", fontSize: "0.85rem", fontWeight: 700, color: "#1E293B", marginBottom: 6 }}>

                  Select Department <span style={{ color: "#DC2626" }}>*</span>

                </label>

                <select

                  value={selectedDept}

                  onChange={(e) => {

                    setSelectedDept(e.target.value);

                    setErrorMsg("");

                  }}

                  style={{

                    width: "100%",

                    padding: "10px 14px",

                    borderRadius: 8,

                    border: "1.5px solid #CBD5E1",

                    fontSize: "0.92rem",

                    fontWeight: 600,

                    color: "#0F172A",

                    background: "#FFFFFF",

                    outline: "none",

                    cursor: "pointer",

                  }}

                >

                  {DEPARTMENTS.map((dept) => (

                    <option key={dept} value={dept}>

                      {dept} — {DEPARTMENT_NAMES[dept] || dept}

                    </option>

                  ))}

                </select>

              </div>

            )}



            {/* 3. Username Input */}

            <div style={{ marginBottom: 18 }}>

              <label style={{ display: "block", fontSize: "0.85rem", fontWeight: 700, color: "#1E293B", marginBottom: 6 }}>

                Username <span style={{ color: "#DC2626" }}>*</span>

              </label>

              <input

                type="text"

                value={username}

                onChange={(e) => {

                  setUsername(e.target.value);

                  setErrorMsg("");

                }}

                placeholder="Enter username"

                autoComplete="username"

                style={{

                  width: "100%",

                  padding: "10px 14px",

                  borderRadius: 8,

                  border: "1.5px solid #CBD5E1",

                  fontSize: "0.92rem",

                  color: "#0F172A",

                  background: "#FFFFFF",

                  outline: "none",

                  boxSizing: "border-box",

                }}

              />

            </div>



            {/* 4. Password Input */}

            <div style={{ marginBottom: 24 }}>

              <label style={{ display: "block", fontSize: "0.85rem", fontWeight: 700, color: "#1E293B", marginBottom: 6 }}>

                Password <span style={{ color: "#DC2626" }}>*</span>

              </label>

              <input

                type="password"

                value={password}

                onChange={(e) => {

                  setPassword(e.target.value);

                  setErrorMsg("");

                }}

                placeholder="Enter password"

                autoComplete="current-password"

                style={{

                  width: "100%",

                  padding: "10px 14px",

                  borderRadius: 8,

                  border: "1.5px solid #CBD5E1",

                  fontSize: "0.92rem",

                  color: "#0F172A",

                  background: "#FFFFFF",

                  outline: "none",

                  boxSizing: "border-box",

                }}

              />

            </div>



            {/* 5. Submit Button */}

            <button

              type="submit"

              disabled={isSubmitting}

              style={{

                width: "100%",

                padding: "12px",

                borderRadius: 8,

                border: "none",

                background: "linear-gradient(90deg, #0A2F7A 0%, #1742B8 100%)",

                color: "#FFFFFF",

                fontSize: "0.95rem",

                fontWeight: 700,

                cursor: isSubmitting ? "not-allowed" : "pointer",

                boxShadow: "0 4px 12px rgba(10, 47, 122, 0.25)",

                transition: "all 0.15s ease",

              }}

            >

              {isSubmitting ? "Authenticating..." : "Sign In"}

            </button>



            {/* Error Message Display */}

            {errorMsg && (

              <div style={{

                marginTop: 16,

                padding: "12px 14px",

                background: "#FEF2F2",

                border: "1px solid #FECACA",

                borderRadius: 8,

                color: "#991B1B",

                fontSize: "0.84rem",

                lineHeight: 1.45,

              }}>

                ⚠️ {errorMsg}

              </div>

            )}

          </form>

        </div>

      </div>

    </div>

  );

}

