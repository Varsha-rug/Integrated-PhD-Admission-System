import React from 'react';
import { ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  breadcrumb?: string;
  onBack?: () => void;
  showBack?: boolean;
  backTo?: string;
}

const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  subtitle,
  actions,
  breadcrumb,
  onBack,
  showBack = false,
  backTo,
}) => {
  const navigate = useNavigate();

  const handleBack = () => {
    if (onBack) {
      onBack();
    } else if (backTo) {
      navigate(backTo);
    } else {
      navigate(-1);
    }
  };

  return (
    <div className="flex items-start justify-between mb-7">
      <div className="flex items-start gap-3.5">
        {showBack && (
          <button
            type="button"
            onClick={handleBack}
            className="mt-0.5 p-2 rounded-md text-gray-500 hover:text-navy-950 bg-white hover:bg-gray-100 border border-gray-200 transition-colors shadow-2xs shrink-0 cursor-pointer"
            title="Go back"
            aria-label="Go back"
          >
            <ArrowLeft size={16} />
          </button>
        )}
        <div>
          {breadcrumb && (
            <p className="text-xs text-gray-400 uppercase tracking-wider font-medium mb-1">
              {breadcrumb}
            </p>
          )}
          <h2 className="text-xl font-bold text-gray-900 leading-tight">{title}</h2>
          {subtitle && (
            <p className="text-sm text-gray-500 mt-1 max-w-2xl leading-relaxed">{subtitle}</p>
          )}
        </div>
      </div>
      {actions && (
        <div className="flex items-center gap-2.5 ml-6 shrink-0">
          {actions}
        </div>
      )}
    </div>
  );
};

export default PageHeader;
