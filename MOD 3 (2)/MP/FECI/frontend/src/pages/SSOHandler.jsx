import React, { useEffect, useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { authAPI } from "../services/api";

export default function SSOHandler() {
  const navigate = useNavigate();
  const { loginWithSSO } = useAuth();
  const [status, setStatus] = useState("verifying"); // 'verifying' | 'success' | 'error'
  const [errorMessage, setErrorMessage] = useState("");
  const executedRef = useRef(false);

  useEffect(() => {
    if (executedRef.current) return;
    executedRef.current = true;

    // Extract authorization code from URL hash (#code=...) or query string (?code=...)
    let code = "";
    if (window.location.hash) {
      const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
      code = hashParams.get("code") || "";
    }
    if (!code && window.location.search) {
      const searchParams = new URLSearchParams(window.location.search);
      code = searchParams.get("code") || "";
    }

    // Immediately cleanse sensitive token/code from browser address bar
    try {
      window.history.replaceState(null, "", window.location.pathname);
    } catch {
      // Ignore URL replacement errors in legacy browsers
    }

    if (!code) {
      setStatus("error");
      setErrorMessage("No Single Sign-On authorization code was provided. Please launch Module 3 from the Admission & Registration staff portal.");
      return;
    }

    // Exchange single-use RS256 authorization code with backend
    authAPI.ssoExchange(code)
      .then((res) => {
        if (res.data?.success && res.data.user) {
          setStatus("success");
          loginWithSSO(res.data.user);
          const target = res.data.targetRoute || (res.data.user.role === "rd" ? "/rd-dashboard" : (res.data.user.role === "research_director" ? "/candidates" : "/interviews"));
          setTimeout(() => {
            navigate(target, { replace: true });
          }, 350);
        } else {
          setStatus("error");
          setErrorMessage(res.data?.message || "SSO Authentication failed: invalid response from server.");
        }
      })
      .catch((err) => {
        setStatus("error");
        const detail = err.response?.data?.detail || err.response?.data?.message || err.message || "Failed to authenticate Single Sign-On authorization code.";
        setErrorMessage(detail);
      });
  }, [navigate, loginWithSSO]);

  return (
    <div style={{
      minHeight: "100vh",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      background: "linear-gradient(135deg, #0F172A 0%, #1E293B 100%)",
      padding: "24px",
      fontFamily: "system-ui, -apple-system, sans-serif"
    }}>
      <div style={{
        background: "#FFFFFF",
        borderRadius: "16px",
        padding: "36px 32px",
        maxWidth: "480px",
        width: "100%",
        boxShadow: "0 25px 50px -12px rgba(0,0,0,0.35)",
        textAlign: "center"
      }}>
        <div style={{
          width: "60px",
          height: "60px",
          borderRadius: "12px",
          background: status === "error" ? "#FEE2E2" : "#EFF6FF",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          margin: "0 auto 20px auto",
          fontSize: "28px"
        }}>
          {status === "verifying" && "🔐"}
          {status === "success" && "✅"}
          {status === "error" && "⚠️"}
        </div>

        <h2 style={{ fontSize: "1.3rem", fontWeight: 800, color: "#0F172A", margin: "0 0 10px 0" }}>
          {status === "verifying" && "Single Sign-On Authentication"}
          {status === "success" && "SSO Verification Successful"}
          {status === "error" && "Authentication Error"}
        </h2>

        {status === "verifying" && (
          <div>
            <p style={{ color: "#475569", fontSize: "0.92rem", lineHeight: 1.5, margin: "0 0 24px 0" }}>
              Verifying cryptographic signature, single-use nonce, and role mapping permissions...
            </p>
            <div style={{
              display: "inline-block",
              width: "36px",
              height: "36px",
              border: "3px solid #E2E8F0",
              borderTopColor: "#2563EB",
              borderRadius: "50%",
              animation: "spin 1s linear infinite"
            }} />
            <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
          </div>
        )}

        {status === "success" && (
          <p style={{ color: "#166534", fontSize: "0.92rem", lineHeight: 1.5, margin: "0 0 10px 0" }}>
            Session authenticated. Redirecting to your assigned module dashboard...
          </p>
        )}

        {status === "error" && (
          <div>
            <div style={{
              background: "#FEF2F2",
              border: "1px solid #FECACA",
              borderRadius: "8px",
              padding: "14px 16px",
              color: "#991B1B",
              fontSize: "0.88rem",
              lineHeight: 1.5,
              textAlign: "left",
              marginBottom: "24px"
            }}>
              <strong>Access Denied:</strong>
              <div style={{ marginTop: "6px" }}>{errorMessage}</div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
              <a
                href="http://127.0.0.1:8000"
                style={{
                  display: "inline-block",
                  background: "#2563EB",
                  color: "#FFFFFF",
                  padding: "11px 20px",
                  borderRadius: "8px",
                  fontSize: "0.90rem",
                  fontWeight: 700,
                  textDecoration: "none"
                }}
              >
                Return to Admission Portal
              </a>
              <button
                type="button"
                onClick={() => navigate("/login")}
                style={{
                  background: "transparent",
                  border: "none",
                  color: "#64748B",
                  fontSize: "0.85rem",
                  cursor: "pointer",
                  textDecoration: "underline"
                }}
              >
                Go to Direct Login
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
