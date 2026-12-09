import React from 'react';
import { Outlet } from 'react-router-dom';
import Sidebar from './Sidebar';
import TopHeader from './TopHeader';

const AppLayout: React.FC = () => {
  return (
    <div className="flex h-screen overflow-hidden bg-gray-50 print:block print:h-auto print:overflow-visible">
      <div className="no-print">
        <Sidebar />
      </div>
      <div className="flex-1 flex flex-col overflow-hidden print:block print:h-auto print:overflow-visible">
        <div className="no-print">
          <TopHeader />
        </div>
        <main className="flex-1 overflow-y-auto print:block print:h-auto print:overflow-visible">
          <Outlet />
        </main>
      </div>
    </div>
  );
};

export default AppLayout;
