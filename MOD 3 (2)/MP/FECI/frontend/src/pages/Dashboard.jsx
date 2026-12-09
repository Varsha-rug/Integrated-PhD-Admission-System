import React, { useEffect, useState, useMemo, useCallback } from "react";
import { applicantsAPI } from "../services/api";
import Header from "../components/Header";
import { Link, useNavigate } from "react-router-dom";
import useCandidateStream from "../hooks/useCandidateStream";
import { 
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell,
  PieChart, Pie, Legend
} from "recharts";
import { 
  Users, UserCheck, UserX, Building2, Tags, 
  ArrowRight, Activity, Database, CheckCircle2, AlertCircle, RefreshCw
} from "lucide-react";

const COLORS = ['#1d4ed8', '#3b82f6', '#60a5fa', '#93c5fd', '#bfdbfe', '#2563eb', '#1e40af'];
const PIE_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6'];

export default function Dashboard() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState("");
  const [dbStatus, setDbStatus] = useState("loading");

  const [dashboardData, setDashboardData] = useState({
    summary: { totalApplicants: 0, shortlistedCount: 0, notShortlistedCount: 0 },
    departmentStats: [],
    categoryStats: [],
    topCandidates: [],
    totalDepartments: 0,
    totalCategories: 0
  });

  const fetchResults = async () => {
    setLoading(true);
    setDbStatus("loading");
    try {
      const res = await applicantsAPI.getShortlisted();
      if (res.data?.success && res.data.data) {
        const { summary, departments } = res.data.data;
        
        let allCands = [];
        let deptStats = [];
        let categoryMap = {};

        Object.values(departments).forEach(dept => {
          if (dept.totalApplicants > 0) {
            allCands.push(...dept.allCandidates);
            
            deptStats.push({
              name: dept.department,
              candidates: dept.totalApplicants,
              shortlisted: dept.shortlistedCount,
              notShortlisted: dept.notShortlistedCount
            });
            
            dept.allCandidates.forEach(c => {
               const cat = c.category || 'GENERAL';
               if (!categoryMap[cat]) categoryMap[cat] = { name: cat, count: 0, shortlisted: 0, highestScore: 0 };
               categoryMap[cat].count++;
               if (c.shortlistingStatus === 'Shortlisted') categoryMap[cat].shortlisted++;
               if (c.entranceExamScore > categoryMap[cat].highestScore) categoryMap[cat].highestScore = c.entranceExamScore;
            });
          }
        });

        const categoryStats = Object.values(categoryMap).sort((a, b) => b.count - a.count);
        
        // top 5 shortlisted candidates global
        const topCandidates = allCands
          .filter(c => c.shortlistingStatus === 'Shortlisted')
          .sort((a, b) => b.entranceExamScore - a.entranceExamScore)
          .slice(0, 5);

        setDashboardData({
          summary: summary || { totalApplicants: 0, shortlistedCount: 0, notShortlistedCount: 0 },
          departmentStats: deptStats,
          categoryStats: categoryStats,
          topCandidates: topCandidates,
          totalDepartments: deptStats.length,
          totalCategories: categoryStats.length
        });
        
        setDbStatus("connected");
        setLastUpdated(new Date().toLocaleTimeString());
      } else {
        setDbStatus("error");
      }
    } catch (err) {
      console.error("Error fetching dashboard data:", err);
      setDbStatus("error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchResults();
  }, []);

  useCandidateStream(fetchResults);

  const shortlistingRate = dashboardData.summary.totalApplicants > 0 
    ? Math.round((dashboardData.summary.shortlistedCount / dashboardData.summary.totalApplicants) * 100) 
    : 0;

  return (
    <>
      <Header
        title="PhD Admission Shortlisting Dashboard"
        subtitle="Monitor candidate eligibility, category-wise ranking, and shortlisting status"
        icon={<Activity />}
      />
      <div className="page-content dashboard-page">
        
        {/* Meta Row */}
        <div className="dashboard-meta-row">
           <div className={`db-status-badge ${dbStatus}`}>
              {dbStatus === 'connected' ? <><CheckCircle2 size={16}/> Connected: {dashboardData.summary.totalApplicants} Applicant Records Loaded</> :
               dbStatus === 'error' ? <><AlertCircle size={16}/> Database Connection Error</> :
               <><Database size={16}/> Loading Database...</>}
           </div>
           <div className="meta-actions">
              <span className="academic-year">Academic Year: 2026</span>
              {lastUpdated && <span className="last-updated">Last updated: {lastUpdated}</span>}
              <button className="btn-refresh" onClick={fetchResults} disabled={loading}>
                 <RefreshCw size={16} className={loading ? 'spinning' : ''} /> Refresh
              </button>
           </div>
        </div>

        {loading && !dashboardData.summary.totalApplicants ? (
          <div className="loading-container">
            <span className="spinner"></span>
            <p>Loading dashboard data...</p>
          </div>
        ) : (
          <div className="dashboard-content">
            
            {/* KPI Cards */}
            <div className="kpi-grid">
               <div className="kpi-card total-kpi">
                  <div className="kpi-icon"><Users size={24}/></div>
                  <div className="kpi-info">
                     <h3>Total Candidates</h3>
                     <div className="kpi-value">{dashboardData.summary.totalApplicants}</div>
                     <p>Applicant records</p>
                  </div>
               </div>
               <div className="kpi-card eligible-kpi">
                  <div className="kpi-icon"><UserCheck size={24}/></div>
                  <div className="kpi-info">
                     <h3>Shortlisted</h3>
                     <div className="kpi-value">{dashboardData.summary.shortlistedCount}</div>
                     <p>Meets criteria</p>
                  </div>
               </div>
               <div className="kpi-card not-eligible-kpi">
                  <div className="kpi-icon"><UserX size={24}/></div>
                  <div className="kpi-info">
                     <h3>Not Shortlisted</h3>
                     <div className="kpi-value">{dashboardData.summary.notShortlistedCount}</div>
                     <p>Below threshold</p>
                  </div>
               </div>
               <div className="kpi-card standard-kpi">
                  <div className="kpi-icon"><Building2 size={24}/></div>
                  <div className="kpi-info">
                     <h3>Departments</h3>
                     <div className="kpi-value">{dashboardData.totalDepartments}</div>
                     <p>Participating</p>
                  </div>
               </div>
               <div className="kpi-card standard-kpi">
                  <div className="kpi-icon"><Tags size={24}/></div>
                  <div className="kpi-info">
                     <h3>Categories</h3>
                     <div className="kpi-value">{dashboardData.totalCategories}</div>
                     <p>Represented</p>
                  </div>
               </div>
            </div>

            {/* Shortlisting Overview */}
            <div className="dashboard-card shortlisting-overview-card">
               <h3>Shortlisting Overview</h3>
               <div className="overview-content">
                  <div className="rate-display">
                     <span className="rate-value">{shortlistingRate}%</span>
                     <span className="rate-label">Shortlisting Rate</span>
                  </div>
                  <div className="progress-bar-container">
                     <div className="progress-fill eligible" style={{ width: `${shortlistingRate}%` }}></div>
                     <div className="progress-fill not-eligible" style={{ width: `${100 - shortlistingRate}%` }}></div>
                  </div>
                  <div className="overview-legend">
                     <div className="legend-item"><span className="dot eligible"></span> Shortlisted ({dashboardData.summary.shortlistedCount})</div>
                     <div className="legend-item"><span className="dot not-eligible"></span> Not Shortlisted ({dashboardData.summary.notShortlistedCount})</div>
                  </div>
               </div>
            </div>

            {/* Charts Grid */}
            <div className="charts-grid">
               <div className="dashboard-card chart-card">
                  <h3>Candidates by Department</h3>
                  <div className="chart-wrapper">
                     <ResponsiveContainer width="100%" height={300}>
                        <BarChart data={dashboardData.departmentStats} margin={{ top: 20, right: 30, left: 0, bottom: 5 }}>
                           <XAxis dataKey="name" tick={{fontSize: 12, fill: '#64748b'}} axisLine={false} tickLine={false} />
                           <YAxis tick={{fontSize: 12, fill: '#64748b'}} axisLine={false} tickLine={false} />
                           <Tooltip cursor={{fill: '#f1f5f9'}} contentStyle={{borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)'}} />
                           <Bar dataKey="candidates" name="Total Candidates" radius={[4, 4, 0, 0]}>
                              {dashboardData.departmentStats.map((entry, index) => (
                                 <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                              ))}
                           </Bar>
                        </BarChart>
                     </ResponsiveContainer>
                  </div>
               </div>
               
               <div className="dashboard-card chart-card">
                  <h3>Candidates by Category</h3>
                  <div className="chart-wrapper">
                     <ResponsiveContainer width="100%" height={300}>
                        <PieChart>
                           <Pie
                              data={dashboardData.categoryStats}
                              cx="50%"
                              cy="50%"
                              innerRadius={60}
                              outerRadius={100}
                              paddingAngle={5}
                              dataKey="count"
                              nameKey="name"
                           >
                              {dashboardData.categoryStats.map((entry, index) => (
                                 <Cell key={`cell-${index}`} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                              ))}
                           </Pie>
                           <Tooltip contentStyle={{borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)'}} />
                           <Legend verticalAlign="bottom" height={36} iconType="circle" wrapperStyle={{fontSize: '12px'}}/>
                        </PieChart>
                     </ResponsiveContainer>
                  </div>
               </div>
            </div>

            {/* Data Tables Grid */}
            <div className="tables-grid">
               <div className="dashboard-card table-card">
                  <h3>Department-wise Shortlisting Summary</h3>
                  <div className="table-responsive">
                     <table className="feci-table dashboard-table">
                        <thead>
                           <tr>
                              <th>Department</th>
                              <th style={{textAlign: 'right'}}>Candidates</th>
                              <th style={{textAlign: 'right'}}>Shortlisted</th>
                              <th style={{textAlign: 'right'}}>Not Shortlisted</th>
                           </tr>
                        </thead>
                        <tbody>
                           {dashboardData.departmentStats.length > 0 ? (
                             dashboardData.departmentStats.map((dept, i) => (
                                <tr key={i}>
                                   <td style={{fontWeight: 500}}>{dept.name}</td>
                                   <td style={{textAlign: 'right'}}>{dept.candidates}</td>
                                   <td style={{textAlign: 'right'}} className="text-success">{dept.shortlisted}</td>
                                   <td style={{textAlign: 'right'}} className="text-danger">{dept.notShortlisted}</td>
                                </tr>
                             ))
                           ) : (
                             <tr><td colSpan="4" className="text-center">No data available</td></tr>
                           )}
                        </tbody>
                     </table>
                  </div>
               </div>

               <div className="dashboard-card table-card">
                  <div className="card-header-flex">
                     <h3>Category-wise Ranking</h3>
                     <Link to="/rankings" className="btn-link">View Ranking</Link>
                  </div>
                  <div className="table-responsive">
                     <table className="feci-table dashboard-table">
                        <thead>
                           <tr>
                              <th>Category</th>
                              <th style={{textAlign: 'right'}}>Candidates</th>
                              <th style={{textAlign: 'right'}}>Shortlisted</th>
                              <th style={{textAlign: 'right'}}>Highest Score</th>
                           </tr>
                        </thead>
                        <tbody>
                           {dashboardData.categoryStats.length > 0 ? (
                             dashboardData.categoryStats.map((cat, i) => (
                                <tr key={i}>
                                   <td style={{fontWeight: 500}}>{cat.name}</td>
                                   <td style={{textAlign: 'right'}}>{cat.count}</td>
                                   <td style={{textAlign: 'right'}} className="text-success">{cat.shortlisted}</td>
                                   <td style={{textAlign: 'right', fontWeight: 600}}>{cat.highestScore}</td>
                                </tr>
                             ))
                           ) : (
                             <tr><td colSpan="4" className="text-center">No data available</td></tr>
                           )}
                        </tbody>
                     </table>
                  </div>
               </div>
            </div>

            {/* Top Candidates */}
            <div className="dashboard-card table-card">
               <div className="card-header-flex">
                  <h3>Top Shortlisted Candidates</h3>
                  <Link to="/shortlisted" className="btn-link">View All <ArrowRight size={16}/></Link>
               </div>
               <div className="table-responsive">
                  <table className="feci-table">
                     <thead>
                        <tr>
                           <th>Rank</th>
                           <th>Applicant ID</th>
                           <th>Candidate Name</th>
                           <th>Department</th>
                           <th>Category</th>
                           <th style={{textAlign: 'right'}}>Entrance Score</th>
                           <th>Status</th>
                        </tr>
                     </thead>
                     <tbody>
                        {dashboardData.topCandidates.length > 0 ? (
                          dashboardData.topCandidates.map((c, i) => (
                             <tr key={c._id}>
                                <td>
                                  {i < 3 ? <span className={`rank-badge rank-${i+1}`}>#{c.departmentRank}</span> : `#${c.departmentRank}`}
                                </td>
                                <td>
                                  <span className="candidate-id-badge">{c.applicantId || c.applicant_id || c.candidateId || "—"}</span>
                                </td>
                                <td style={{fontWeight: 500}}>{c.name}</td>
                                <td><span className="dept-badge">{c.department}</span></td>
                                <td>{c.category}</td>
                                <td style={{textAlign: 'right', fontWeight: 600, color: 'var(--blue-primary)'}}>{c.entranceExamScore}</td>
                                <td><span className="status-badge eligible">Shortlisted</span></td>
                             </tr>
                          ))
                        ) : (
                          <tr><td colSpan="7" className="text-center py-8 text-slate-500">No shortlisted candidates found</td></tr>
                        )}
                     </tbody>
                  </table>
               </div>
            </div>

            {/* Quick Actions */}
            <div className="dashboard-card quick-actions-card">
               <h3>Quick Actions</h3>
               <div className="quick-actions-grid">
                  <Link to="/candidates" className="quick-action-btn">
                     <Users size={20}/> View Candidates
                  </Link>
                  <Link to="/eligibility" className="quick-action-btn">
                     <CheckCircle2 size={20}/> Process Eligibility
                  </Link>
                  <Link to="/shortlisted" className="quick-action-btn">
                     <UserCheck size={20}/> View Shortlisted Candidates
                  </Link>
                  <Link to="/rankings" className="quick-action-btn">
                     <Activity size={20}/> View Category Ranking
                  </Link>
                  <button className="quick-action-btn secondary" onClick={fetchResults}>
                     <RefreshCw size={20}/> Refresh Database
                  </button>
               </div>
            </div>

          </div>
        )}
      </div>
    </>
  );
}
