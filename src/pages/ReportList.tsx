
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import type { DailyReport } from '@/lib/types';
import { formatDate } from '@/lib/utils';

export function ReportList() {
  const [reports, setReports] = useState<DailyReport[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchReports = async () => {
      const { data, error } = await supabase
        .from('daily_reports')
        .select('*')
        .order('report_date', { ascending: false });

      if (error) {
        console.error('Error fetching reports:', error);
      } else {
        setReports(data || []);
      }
      setLoading(false);
    };

    fetchReports();
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 p-4 sm:p-6">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex items-center justify-between border-b border-slate-200 pb-4">
          <h1 className="text-xl font-semibold text-slate-900">Saved Reports</h1>
          <Link
            to="/report"
            className="px-3 py-1.5 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 transition-colors"
          >
            New Report
          </Link>
        </div>

        {loading ? (
          <p>Loading...</p>
        ) : reports.length === 0 ? (
          <p>No saved reports found.</p>
        ) : (
          <div className="grid gap-4">
            {reports.map((report) => (
              <Link
                key={report.id}
                to={`/report/${report.id}`}
                className="block p-4 bg-white border border-slate-200 rounded-lg hover:border-blue-300 transition-colors"
              >
                <div className="flex justify-between">
                  <h2 className="font-semibold">{report.project_name}</h2>
                  <span className="text-sm text-slate-500">{formatDate(report.report_date)}</span>
                </div>
                <p className="text-sm text-slate-600">Report No: {report.report_no}</p>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
