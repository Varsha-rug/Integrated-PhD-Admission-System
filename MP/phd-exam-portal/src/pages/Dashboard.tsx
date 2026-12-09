import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { EntranceInchargeDashboard } from '../components/dashboards/EntranceInchargeDashboard';
import { RDOverview } from './rd/RDOverview';
import { AssociateDeanDashboard } from '../components/dashboards/AssociateDeanDashboard';
import { HODDashboard } from '../components/dashboards/HODDashboard';
import { DeptInchargeDashboard } from '../components/dashboards/DeptInchargeDashboard';

const Dashboard: React.FC = () => {
  const { userRole } = useAuth();

  if (userRole === 'entrance_exam_incharge') {
    return <EntranceInchargeDashboard />;
  }
  if (userRole === 'research_director') {
    return <RDOverview />;
  }
  if (userRole === 'associate_dean' || userRole === 'dean') {
    return <AssociateDeanDashboard />;
  }
  if (userRole === 'hod') {
    return <HODDashboard />;
  }
  if (userRole === 'dept_exam_incharge') {
    return <DeptInchargeDashboard />;
  }

  return <Navigate to="/login" replace />;
};

export default Dashboard;
