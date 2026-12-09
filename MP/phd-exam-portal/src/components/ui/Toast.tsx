import React, { useEffect } from 'react';
import { CheckCircle, AlertCircle, AlertTriangle, Info, X } from 'lucide-react';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

interface ToastProps {
  message: string;
  type?: ToastType;
  onClose: () => void;
  duration?: number;
}

const toastConfig = {
  success: { icon: CheckCircle, classes: 'bg-white border-emerald-500 text-emerald-700', iconClass: 'text-emerald-500' },
  error:   { icon: AlertCircle, classes: 'bg-white border-red-500 text-red-700',         iconClass: 'text-red-500'     },
  warning: { icon: AlertTriangle, classes: 'bg-white border-amber-500 text-amber-700',  iconClass: 'text-amber-500'   },
  info:    { icon: Info,         classes: 'bg-white border-blue-500 text-blue-700',      iconClass: 'text-blue-500'    },
};

const Toast: React.FC<ToastProps> = ({
  message,
  type = 'success',
  onClose,
  duration = 4000,
}) => {
  const { icon: Icon, classes, iconClass } = toastConfig[type];

  useEffect(() => {
    const timer = setTimeout(onClose, duration);
    return () => clearTimeout(timer);
  }, [onClose, duration]);

  return (
    <div
      className={`
        flex items-start gap-3 p-4 rounded-lg border-l-4 shadow-lg max-w-sm w-full
        ${classes}
      `}
    >
      <Icon size={16} className={`mt-0.5 shrink-0 ${iconClass}`} />
      <p className="text-sm font-medium flex-1">{message}</p>
      <button onClick={onClose} className="ml-1 text-gray-400 hover:text-gray-600 transition-colors">
        <X size={14} />
      </button>
    </div>
  );
};

// Toast Container that renders in a portal-like fixed position
interface ToastContainerProps {
  toasts: Array<{ id: string; message: string; type: ToastType }>;
  onClose: (id: string) => void;
}

export const ToastContainer: React.FC<ToastContainerProps> = ({ toasts, onClose }) => {
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-6 right-6 z-[100] flex flex-col gap-3">
      {toasts.map((toast) => (
        <Toast
          key={toast.id}
          message={toast.message}
          type={toast.type}
          onClose={() => onClose(toast.id)}
        />
      ))}
    </div>
  );
};

export default Toast;
