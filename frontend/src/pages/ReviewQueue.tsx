import React, { useState, useEffect } from 'react';
import api from '../services/api';
import RecordDrawer from '../components/RecordDrawer';
import { 
  Flame, 
  Lightbulb, 
  Plane, 
  HelpCircle,
  Eye,
  RefreshCw,
  Search,
  Filter,
  CheckSquare,
  Square,
  Sparkles,
  SearchCheck
} from 'lucide-react';

interface NormalizedRecord {
  scope: string;
  activity_type: string;
  original_quantity: number;
  original_unit: string;
  data_date: string;
}

interface EmissionRecord {
  id: string;
  co2e_kg: number;
  status: 'INGESTED' | 'VALIDATED' | 'SUSPICIOUS' | 'FAILED' | 'APPROVED' | 'LOCKED_FOR_AUDIT';
  normalized_record_detail: NormalizedRecord;
}

const ReviewQueue: React.FC = () => {
  const [records, setRecords] = useState<EmissionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  
  // Selection states for batch actions
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  
  // Filter and search parameters
  const [statusFilter, setStatusFilter] = useState('VALIDATED'); // defaults to showing Validated review queue
  const [scopeFilter, setScopeFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  
  // Detail Drawer state
  const [activeRecordId, setActiveRecordId] = useState<string | null>(null);

  const fetchRecords = async () => {
    try {
      setLoading(true);
      let queryParams = `?search=${searchQuery}`;
      if (statusFilter && statusFilter !== 'ALL') {
        queryParams += `&status=${statusFilter}`;
      }
      if (scopeFilter) {
        queryParams += `&scope=${scopeFilter}`;
      }
      
      const response = await api.get<EmissionRecord[]>(`/api/emission-records/${queryParams}`);
      setRecords(response.data);
      setSelectedIds([]); // clear batch selections
    } catch (err) {
      console.error('Failed to load review queue records', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRecords();
  }, [statusFilter, scopeFilter]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchRecords();
  };

  const toggleSelectAll = () => {
    // Select only rows that are eligible for approval (not approved/locked already)
    const approvableRows = records.filter(r => ['INGESTED', 'VALIDATED', 'SUSPICIOUS', 'FAILED'].includes(r.status));
    
    if (selectedIds.length === approvableRows.length && approvableRows.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(approvableRows.map(r => r.id));
    }
  };

  const toggleSelectRow = (id: string) => {
    if (selectedIds.includes(id)) {
      setSelectedIds(selectedIds.filter(item => item !== id));
    } else {
      setSelectedIds([...selectedIds, id]);
    }
  };

  const handleBatchApprove = async () => {
    if (selectedIds.length === 0) return;
    const confirm = window.confirm(`Are you sure you want to approve ${selectedIds.length} records in batch?`);
    if (!confirm) return;

    try {
      setLoading(true);
      await api.post('/api/emission-records/batch-approve/', {
        ids: selectedIds,
        notes: 'Analyst batch approval.'
      });
      fetchRecords();
    } catch (err) {
      console.error('Batch approval failed', err);
      alert('Error approving records');
    }
  };

  const getScopeIcon = (scope: string) => {
    switch (scope) {
      case 'SCOPE_1':
        return <span className="flex items-center gap-1 font-bold text-orange-600 dark:text-orange-400"><Flame className="h-3.5 w-3.5" />Scope 1</span>;
      case 'SCOPE_2':
        return <span className="flex items-center gap-1 font-bold text-blue-600 dark:text-blue-400"><Lightbulb className="h-3.5 w-3.5" />Scope 2</span>;
      case 'SCOPE_3':
        return <span className="flex items-center gap-1 font-bold text-purple-600 dark:text-purple-400"><Plane className="h-3.5 w-3.5" />Scope 3</span>;
      default:
        return <span className="flex items-center gap-1 text-slate-400"><HelpCircle className="h-3.5 w-3.5" />Scope ?</span>;
    }
  };

  const getStatusClass = (status: string) => {
    switch (status) {
      case 'INGESTED':
        return 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300';
      case 'VALIDATED':
        return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/20 dark:text-emerald-400';
      case 'SUSPICIOUS':
        return 'bg-amber-50 text-amber-700 dark:bg-amber-950/20 dark:text-amber-400';
      case 'FAILED':
        return 'bg-red-50 text-red-700 dark:bg-red-950/20 dark:text-red-400';
      case 'APPROVED':
        return 'bg-brand-50 text-brand-700 dark:bg-brand-950/20 dark:text-brand-400';
      case 'LOCKED_FOR_AUDIT':
        return 'bg-slate-900 text-white dark:bg-white dark:text-slate-900';
      default:
        return 'bg-slate-50 text-slate-500';
    }
  };

  return (
    <div className="flex flex-col h-full space-y-6">
      
      {/* Search and Filters Header */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-950">
        <div className="flex flex-col md:flex-row gap-4 items-center justify-between">
          
          {/* Status Tabs */}
          <div className="flex flex-wrap gap-1 bg-slate-50 p-1 rounded-lg dark:bg-slate-900 border border-slate-100 dark:border-slate-800/30">
            {['VALIDATED', 'SUSPICIOUS', 'APPROVED', 'LOCKED_FOR_AUDIT', 'FAILED', 'ALL'].map((status) => (
              <button
                key={status}
                onClick={() => setStatusFilter(status)}
                className={`rounded-md px-3.5 py-1.5 text-xs font-bold transition-all ${
                  statusFilter === status 
                    ? 'bg-white text-slate-800 shadow-sm dark:bg-slate-950 dark:text-white' 
                    : 'text-slate-500 hover:text-slate-700 dark:text-slate-400'
                }`}
              >
                {status.replace(/_/g, ' ')}
              </button>
            ))}
          </div>

          {/* Scope selection and Search form */}
          <form onSubmit={handleSearchSubmit} className="flex flex-wrap w-full md:w-auto items-center gap-3">
            
            {/* Scope select */}
            <div className="relative">
              <select
                value={scopeFilter}
                onChange={(e) => setScopeFilter(e.target.value)}
                className="appearance-none block rounded-lg border border-slate-200 bg-transparent py-2 pl-3 pr-8 text-xs font-semibold dark:border-slate-800 focus:outline-none focus:border-brand-500"
              >
                <option value="">All Scopes</option>
                <option value="SCOPE_1">Scope 1 (Direct)</option>
                <option value="SCOPE_2">Scope 2 (Indirect Grid)</option>
                <option value="SCOPE_3">Scope 3 (Other Indirect)</option>
              </select>
              <Filter className="absolute right-2.5 top-2.5 h-3.5 w-3.5 text-slate-400 pointer-events-none" />
            </div>

            {/* Search Input */}
            <div className="relative w-full sm:w-auto">
              <input
                type="text"
                placeholder="Search activity type..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="block w-full rounded-lg border border-slate-200 bg-transparent py-2 pl-8 pr-3 text-xs dark:border-slate-800 focus:outline-none focus:border-brand-500"
              />
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
            </div>

            {/* Refresh */}
            <button
              type="button"
              onClick={fetchRecords}
              className="rounded-lg border border-slate-200 p-2 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900"
              title="Refresh Queue"
            >
              <RefreshCw className="h-4 w-4 text-slate-400" />
            </button>

          </form>

        </div>
      </div>

      {/* Batch Actions Bar */}
      {selectedIds.length > 0 && (
        <div className="flex items-center justify-between rounded-xl bg-brand-50 border border-brand-200/30 p-4 dark:bg-brand-950/20">
          <div className="flex items-center gap-2">
            <CheckSquare className="h-4.5 w-4.5 text-brand-600 dark:text-brand-400" />
            <span className="text-xs font-bold text-brand-800 dark:text-brand-300">
              {selectedIds.length} records selected for bulk validation
            </span>
          </div>
          <button
            onClick={handleBatchApprove}
            className="flex items-center gap-1.5 rounded-lg bg-brand-600 px-4 py-2 text-xs font-bold text-white hover:bg-brand-500 shadow-md shadow-brand-600/10"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Bulk Approve Selected
          </button>
        </div>
      )}

      {/* Data Table */}
      <div className="flex-1 rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-950 overflow-hidden flex flex-col">
        {loading ? (
          <div className="flex flex-1 items-center justify-center">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-brand-500 border-t-transparent"></div>
          </div>
        ) : records.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center text-slate-400">
            <SearchCheck className="h-10 w-10 text-slate-300 dark:text-slate-700 mb-2" />
            <p className="text-xs font-bold">Review queue is empty</p>
            <p className="text-[10px] text-slate-400 mt-1">Adjust filters or upload new database logs.</p>
          </div>
        ) : (
          <div className="flex-1 overflow-x-auto">
            <table className="min-w-full text-left text-xs leading-normal">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-100 text-slate-400 font-bold uppercase tracking-wider text-[10px] dark:bg-slate-900/60 dark:border-slate-800">
                  <th className="px-4 py-3.5 w-10 text-center">
                    {/* Select All Checkbox */}
                    {['INGESTED', 'VALIDATED', 'SUSPICIOUS', 'FAILED'].includes(statusFilter) && (
                      <button onClick={toggleSelectAll} className="text-slate-400 hover:text-brand-500">
                        {selectedIds.length === records.filter(r => ['INGESTED', 'VALIDATED', 'SUSPICIOUS', 'FAILED'].includes(r.status)).length && selectedIds.length > 0 ? (
                          <CheckSquare className="h-4.5 w-4.5 text-brand-500" />
                        ) : (
                          <Square className="h-4.5 w-4.5" />
                        )}
                      </button>
                    )}
                  </th>
                  <th className="px-5 py-3.5">Activity Scope</th>
                  <th className="px-5 py-3.5">Type</th>
                  <th className="px-5 py-3.5 text-right">Raw Activity Vol</th>
                  <th className="px-5 py-3.5 text-right">CO2e Emissions</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5">Date</th>
                  <th className="px-4 py-3.5 w-12 text-center">Audit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {records.map((row) => (
                  <tr 
                    key={row.id} 
                    onDoubleClick={() => setActiveRecordId(row.id)}
                    className="hover:bg-slate-50/50 cursor-pointer dark:hover:bg-slate-900/20"
                  >
                    <td className="px-4 py-3.5 text-center" onClick={(e) => e.stopPropagation()}>
                      {['INGESTED', 'VALIDATED', 'SUSPICIOUS', 'FAILED'].includes(row.status) && (
                        <button onClick={() => toggleSelectRow(row.id)} className="text-slate-400 hover:text-brand-500">
                          {selectedIds.includes(row.id) ? (
                            <CheckSquare className="h-4.5 w-4.5 text-brand-500" />
                          ) : (
                            <Square className="h-4.5 w-4.5" />
                          )}
                        </button>
                      )}
                    </td>
                    <td className="px-5 py-3.5">{getScopeIcon(row.normalized_record_detail.scope)}</td>
                    <td className="px-5 py-3.5 font-bold text-slate-700 dark:text-slate-300 capitalize">
                      {row.normalized_record_detail.activity_type.replace(/_/g, ' ')}
                    </td>
                    <td className="px-5 py-3.5 text-right font-medium text-slate-500">
                      {row.normalized_record_detail.original_quantity.toLocaleString()} {row.normalized_record_detail.original_unit}
                    </td>
                    <td className="px-5 py-3.5 text-right font-extrabold text-brand-600 dark:text-brand-400">
                      {Number(row.co2e_kg).toLocaleString()} kg CO2e
                    </td>
                    <td className="px-5 py-3.5">
                      <span className={`rounded-full px-2 py-0.5 font-semibold text-[9px] ${getStatusClass(row.status)}`}>
                        {row.status.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-slate-400 font-medium">{row.normalized_record_detail.data_date}</td>
                    <td className="px-4 py-3.5 text-center" onClick={(e) => e.stopPropagation()}>
                      <button 
                        onClick={() => setActiveRecordId(row.id)}
                        className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                        title="Audit Row"
                      >
                        <Eye className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Record detail drawer */}
      <RecordDrawer 
        recordId={activeRecordId} 
        onClose={() => setActiveRecordId(null)}
        onUpdate={fetchRecords}
      />

    </div>
  );
};

export default ReviewQueue;
