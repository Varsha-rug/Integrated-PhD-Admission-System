import React from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function Header({ title, subtitle, icon }) {
  const navigate = useNavigate();
  const { user } = useAuth();

  const handleBackToMainDashboard = () => {
    if (document.referrer && (document.referrer.includes("8000") || document.referrer.includes("#admin"))) {
      window.location.href = document.referrer;
    } else {
      window.location.href = "http://127.0.0.1:8000/#admin";
    }
  };

  return (
    <div className="top-header">
      <div className="header-left">
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          {icon && (
            <span style={{
              width: 34,
              height: 34,
              borderRadius: 8,
              background: "var(--blue-xlight)",
              color: "var(--blue-primary)",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}>
              {icon}
            </span>
          )}
          <div>
            <div className="header-title">{title}</div>
            {subtitle && <div className="header-subtitle">{subtitle}</div>}
          </div>
        </div>
      </div>
      <div className="header-right" style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <button
          type="button"
          onClick={handleBackToMainDashboard}
          title="Return to Main Dashboard"
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            padding: "7px 14px",
            borderRadius: 6,
            border: "1.5px solid #1E3A8A",
            background: "#EFF6FF",
            color: "#1E3A8A",
            fontSize: "0.82rem",
            fontWeight: 700,
            cursor: "pointer",
            transition: "all 0.15s ease",
          }}
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <line x1="19" y1="12" x2="5" y2="12" />
            <polyline points="12 19 5 12 12 5" />
          </svg>
          <span>Back to Main Dashboard</span>
        </button>
      </div>
    </div>
  );
}
