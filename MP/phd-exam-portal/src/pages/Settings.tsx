import React, { useState, useEffect } from 'react';
import PageHeader from '../components/ui/PageHeader';
import Button from '../components/ui/Button';
import { ToastContainer } from '../components/ui/Toast';
import { useToast } from '../hooks/useToast';
import { useExam } from '../context/ExamContext';
import { settingsApi } from '../services/api';
import { Save, Loader2 } from 'lucide-react';

const Settings: React.FC = () => {
  const { config, setConfig } = useExam();
  const { toasts, showToast, removeToast } = useToast();

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSavingExam, setIsSavingExam] = useState<boolean>(false);
  const [isSavingSystem, setIsSavingSystem] = useState<boolean>(false);

  const [examSettings, setExamSettings] = useState({
    defaultDuration: '3 Hours',
    morningStart: '09:00',
    morningEnd: '12:00',
    afternoonStart: '14:00',
    afternoonEnd: '17:00',
  });

  const [systemSettings, setSystemSettings] = useState({
    academicYear: config.academicYear || '2026–27',
    institutionName: 'Puducherry Technological University',
    portalTitle: 'Ph.D. Online Exam Conduction and Result Publishing',
  });

  // Fetch persisted settings from the backend on mount
  useEffect(() => {
    let isMounted = true;
    async function loadSettings() {
      try {
        setIsLoading(true);
        const res = await settingsApi.getSettings();
        if (!isMounted) return;

        if (res.success && res.data) {
          if (res.data.examSettings) {
            setExamSettings(res.data.examSettings);
            // Also synchronize with exam configuration context
            setConfig((prev) => ({
              ...prev,
              examDuration: res.data.examSettings.defaultDuration || prev.examDuration,
              morningSlotStart: res.data.examSettings.morningStart || prev.morningSlotStart,
              morningSlotEnd: res.data.examSettings.morningEnd || prev.morningSlotEnd,
              afternoonSlotStart: res.data.examSettings.afternoonStart || prev.afternoonSlotStart,
              afternoonSlotEnd: res.data.examSettings.afternoonEnd || prev.afternoonSlotEnd,
            }));
          }
          if (res.data.systemSettings) {
            setSystemSettings(res.data.systemSettings);
            setConfig((prev) => ({
              ...prev,
              academicYear: res.data.systemSettings.academicYear || prev.academicYear,
            }));
          }
        }
      } catch (err: any) {
        console.warn('Failed to load settings from server:', err);
        showToast(err.message || 'Failed to load portal settings from database.', 'error');
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }

    loadSettings();
    return () => {
      isMounted = false;
    };
  }, []);

  // Save Examination Settings
  const handleExamSave = async () => {
    // Client-side validation
    if (!examSettings.defaultDuration) {
      showToast('Please select a valid exam duration.', 'warning');
      return;
    }
    if (examSettings.morningStart >= examSettings.morningEnd) {
      showToast('Morning start time must be before morning end time.', 'warning');
      return;
    }
    if (examSettings.morningEnd > examSettings.afternoonStart) {
      showToast('Morning slot must end before the afternoon slot starts.', 'warning');
      return;
    }
    if (examSettings.afternoonStart >= examSettings.afternoonEnd) {
      showToast('Afternoon start time must be before afternoon end time.', 'warning');
      return;
    }

    try {
      setIsSavingExam(true);
      const res = await settingsApi.updateExamSettings(examSettings);
      if (res.success) {
        showToast(res.message || 'Examination settings saved successfully.', 'success');
        if (res.data?.examSettings) {
          setExamSettings(res.data.examSettings);
        }
        // Propagate updated exam settings across application context
        setConfig((prev) => ({
          ...prev,
          examDuration: examSettings.defaultDuration,
          morningSlotStart: examSettings.morningStart,
          morningSlotEnd: examSettings.morningEnd,
          afternoonSlotStart: examSettings.afternoonStart,
          afternoonSlotEnd: examSettings.afternoonEnd,
        }));
      } else {
        showToast(res.error || res.message || 'Failed to save examination settings.', 'error');
      }
    } catch (err: any) {
      showToast(err.message || 'Error occurred while saving examination settings.', 'error');
    } finally {
      setIsSavingExam(false);
    }
  };

  // Save System Settings
  const handleSystemSave = async () => {
    // Client-side validation
    if (!systemSettings.academicYear || systemSettings.academicYear.trim().length === 0) {
      showToast('Academic year is required.', 'warning');
      return;
    }
    if (!systemSettings.institutionName || systemSettings.institutionName.trim().length < 2) {
      showToast('Institution name must be at least 2 characters.', 'warning');
      return;
    }
    if (!systemSettings.portalTitle || systemSettings.portalTitle.trim().length < 2) {
      showToast('Portal title must be at least 2 characters.', 'warning');
      return;
    }

    try {
      setIsSavingSystem(true);
      const res = await settingsApi.updateSystemSettings(systemSettings);
      if (res.success) {
        showToast(res.message || 'System settings saved successfully.', 'success');
        if (res.data?.systemSettings) {
          setSystemSettings(res.data.systemSettings);
        }
        // Propagate academic year across application context
        setConfig((prev) => ({
          ...prev,
          academicYear: systemSettings.academicYear.trim(),
        }));
      } else {
        showToast(res.error || res.message || 'Failed to save system settings.', 'error');
      }
    } catch (err: any) {
      showToast(err.message || 'Error occurred while saving system settings.', 'error');
    } finally {
      setIsSavingSystem(false);
    }
  };

  return (
    <div className="p-6 lg:p-8 max-w-screen-xl select-none space-y-6">
      <PageHeader
        title="Settings"
        subtitle="Configure examination defaults and system preferences."
        breadcrumb="Settings"
        showBack={true}
        backTo="/"
      />

      {isLoading ? (
        <div className="card p-12 text-center text-gray-500">
          <Loader2 className="animate-spin inline-block mb-2 text-navy-700" size={28} />
          <p className="text-sm">Loading portal configuration from database...</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Examination Settings */}
          <div className="card">
            <div className="px-5 py-4 border-b border-gray-100">
              <h3 className="text-sm font-semibold text-gray-900">Examination Settings</h3>
              <p className="text-xs text-gray-500 mt-0.5">Default parameters for examination scheduling.</p>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <label className="form-label">Default Exam Duration</label>
                <select
                  className="form-select"
                  value={examSettings.defaultDuration}
                  onChange={(e) => setExamSettings({ ...examSettings, defaultDuration: e.target.value })}
                >
                  <option>2 Hours</option>
                  <option>3 Hours</option>
                  <option>3.5 Hours</option>
                  <option>4 Hours</option>
                </select>
              </div>

              <div>
                <label className="form-label">Morning Slot — Start Time</label>
                <input
                  type="time"
                  className="form-input"
                  value={examSettings.morningStart}
                  onChange={(e) => setExamSettings({ ...examSettings, morningStart: e.target.value })}
                />
              </div>

              <div>
                <label className="form-label">Morning Slot — End Time</label>
                <input
                  type="time"
                  className="form-input"
                  value={examSettings.morningEnd}
                  onChange={(e) => setExamSettings({ ...examSettings, morningEnd: e.target.value })}
                />
              </div>

              <div>
                <label className="form-label">Afternoon Slot — Start Time</label>
                <input
                  type="time"
                  className="form-input"
                  value={examSettings.afternoonStart}
                  onChange={(e) => setExamSettings({ ...examSettings, afternoonStart: e.target.value })}
                />
              </div>

              <div>
                <label className="form-label">Afternoon Slot — End Time</label>
                <input
                  type="time"
                  className="form-input"
                  value={examSettings.afternoonEnd}
                  onChange={(e) => setExamSettings({ ...examSettings, afternoonEnd: e.target.value })}
                />
              </div>

              <div className="pt-2">
                <Button
                  variant="primary"
                  icon={isSavingExam ? Loader2 : Save}
                  disabled={isSavingExam}
                  onClick={handleExamSave}
                >
                  {isSavingExam ? 'Saving...' : 'Save Examination Settings'}
                </Button>
              </div>
            </div>
          </div>

          {/* System Settings */}
          <div className="space-y-6">
            <div className="card">
              <div className="px-5 py-4 border-b border-gray-100">
                <h3 className="text-sm font-semibold text-gray-900">System Settings</h3>
                <p className="text-xs text-gray-500 mt-0.5">General portal configuration.</p>
              </div>
              <div className="p-5 space-y-4">
                <div>
                  <label className="form-label">Academic Year</label>
                  <input
                    type="text"
                    className="form-input"
                    value={systemSettings.academicYear}
                    onChange={(e) => setSystemSettings({ ...systemSettings, academicYear: e.target.value })}
                    placeholder="e.g. 2026–27"
                  />
                </div>

                <div>
                  <label className="form-label">Institution Name</label>
                  <input
                    type="text"
                    className="form-input"
                    value={systemSettings.institutionName}
                    onChange={(e) => setSystemSettings({ ...systemSettings, institutionName: e.target.value })}
                  />
                </div>

                <div>
                  <label className="form-label">Portal Title</label>
                  <input
                    type="text"
                    className="form-input"
                    value={systemSettings.portalTitle}
                    onChange={(e) => setSystemSettings({ ...systemSettings, portalTitle: e.target.value })}
                  />
                </div>

                <div className="pt-2">
                  <Button
                    variant="primary"
                    icon={isSavingSystem ? Loader2 : Save}
                    disabled={isSavingSystem}
                    onClick={handleSystemSave}
                  >
                    {isSavingSystem ? 'Saving...' : 'Save System Settings'}
                  </Button>
                </div>
              </div>
            </div>
          </div>

          {/* About */}
          <div className="card lg:col-span-2">
            <div className="px-5 py-4 border-b border-gray-100">
              <h3 className="text-sm font-semibold text-gray-900">About This Portal</h3>
            </div>
            <div className="p-5">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                {[
                  { label: 'Portal Version',   value: '1.0.0' },
                  { label: 'Build',            value: 'Production' },
                  { label: 'Academic Year',    value: systemSettings.academicYear || config.academicYear },
                  { label: 'Total Departments',value: '13' },
                ].map((item) => (
                  <div key={item.label} className="p-3 bg-gray-50 rounded-md border border-gray-100">
                    <p className="text-xs text-gray-500 mb-1">{item.label}</p>
                    <p className="text-sm font-semibold text-gray-900">{item.value}</p>
                  </div>
                ))}
              </div>
              <p className="text-xs text-gray-400 mt-4">
                {systemSettings.institutionName} — {systemSettings.portalTitle}.
                All examination data is managed in compliance with institutional policies.
              </p>
            </div>
          </div>
        </div>
      )}

      <ToastContainer toasts={toasts} onClose={removeToast} />
    </div>
  );
};

export default Settings;
