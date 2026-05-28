import React, { useState, useEffect } from 'react';
import api from '../services/api';
import { 
  UploadCloud, 
  CheckCircle2, 
  XCircle, 
  Loader2, 
  HelpCircle,
  Database,
  RefreshCw,
  FolderOpen
} from 'lucide-react';

interface DataSource {
  id: string;
  name: string;
  type: string;
}

interface UploadSession {
  id: string;
  data_source_name: string;
  data_source_type: string;
  status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
  file_name: string;
  file_size: number;
  row_count: number;
  error_message: string;
  created_at: string;
}

const Upload: React.FC = () => {
  const [sources, setSources] = useState<DataSource[]>([]);
  const [sessions, setSessions] = useState<UploadSession[]>([]);
  const [selectedSource, setSelectedSource] = useState('');
  const [file, setFile] = useState<File | null>(null);
  
  const [uploading, setUploading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [dragActive, setDragActive] = useState(false);

  const fetchSourcesAndSessions = async () => {
    try {
      setLoading(true);
      const sourcesRes = await api.get<DataSource[]>('/api/datasources/');
      setSources(sourcesRes.data);

      const sessionsRes = await api.get<UploadSession[]>('/api/upload-sessions/');
      setSessions(sessionsRes.data);
    } catch (err) {
      console.error('Failed to load uploads view context', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSourcesAndSessions();
  }, []);

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      setFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setFile(e.target.files[0]);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file || !selectedSource) {
      alert('Please select a data source and a file to upload.');
      return;
    }

    setUploading(true);
    const formData = new FormData();
    formData.append('file', file);
    formData.append('data_source', selectedSource);

    try {
      await api.post('/api/upload-sessions/upload-file/', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });
      setFile(null);
      setSelectedSource('');
      // Refresh list
      fetchSourcesAndSessions();
    } catch (err: any) {
      console.error('Failed to upload file', err);
      alert(err.response?.data?.error || 'File upload failed. Verify columns matching configs.');
    } finally {
      setUploading(false);
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'COMPLETED':
        return <CheckCircle2 className="h-4.5 w-4.5 text-emerald-500" />;
      case 'FAILED':
        return <XCircle className="h-4.5 w-4.5 text-red-500" />;
      case 'PROCESSING':
      case 'PENDING':
        return <Loader2 className="h-4.5 w-4.5 animate-spin text-blue-500" />;
      default:
        return <HelpCircle className="h-4.5 w-4.5 text-slate-400" />;
    }
  };

  const getStatusClass = (status: string) => {
    switch (status) {
      case 'COMPLETED':
        return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/20 dark:text-emerald-400';
      case 'FAILED':
        return 'bg-red-50 text-red-700 dark:bg-red-950/20 dark:text-red-400';
      case 'PROCESSING':
      case 'PENDING':
        return 'bg-blue-50 text-blue-700 dark:bg-blue-950/20 dark:text-blue-400';
      default:
        return 'bg-slate-50 text-slate-700 dark:bg-slate-900 dark:text-slate-400';
    }
  };

  return (
    <div className="space-y-6">
      
      {/* Upload layout and sidebar */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        
        {/* File Drag and Drop form */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-950 lg:col-span-1">
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 uppercase tracking-wide mb-4 flex items-center gap-1.5">
            <UploadCloud className="h-5 w-5 text-slate-400" />
            Ingest Activity Logs
          </h3>

          <form onSubmit={handleSubmit} className="space-y-5">
            
            {/* Datasource Selection */}
            <div>
              <label className="text-xs font-semibold text-slate-500 dark:text-slate-400">Select Data Source Type</label>
              <select
                required
                value={selectedSource}
                onChange={(e) => setSelectedSource(e.target.value)}
                className="mt-1.5 block w-full rounded-lg border border-slate-200 bg-transparent px-3.5 py-2.5 text-sm dark:border-slate-800 focus:outline-none focus:border-brand-500"
              >
                <option value="" disabled className="text-slate-500">Choose Source System...</option>
                {sources.map((s) => (
                  <option key={s.id} value={s.id} className="dark:bg-slate-950 dark:text-slate-200">
                    {s.name} ({s.type})
                  </option>
                ))}
              </select>
            </div>

            {/* Drag & Drop Area */}
            <div 
              onDragEnter={handleDrag}
              onDragLeave={handleDrag}
              onDragOver={handleDrag}
              onDrop={handleDrop}
              className={`relative flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-6 text-center transition ${
                dragActive 
                  ? 'border-brand-500 bg-brand-50/10 dark:bg-brand-950/10' 
                  : 'border-slate-200 hover:border-slate-300 dark:border-slate-800'
              }`}
            >
              <input
                type="file"
                id="file-upload"
                onChange={handleFileChange}
                accept=".csv,.json,.xlsx,.xls"
                className="hidden"
              />
              
              <FolderOpen className="h-10 w-10 text-slate-300 dark:text-slate-700 mb-3" />
              
              {file ? (
                <div className="space-y-1">
                  <p className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate max-w-44">{file.name}</p>
                  <p className="text-[10px] text-slate-400 font-medium">{(file.size / 1024).toFixed(1)} KB</p>
                  <button
                    type="button"
                    onClick={() => setFile(null)}
                    className="text-[10px] font-bold text-red-500 hover:underline mt-2"
                  >
                    Clear selection
                  </button>
                </div>
              ) : (
                <label htmlFor="file-upload" className="cursor-pointer">
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-300">Drag & drop files here</p>
                  <p className="text-[10px] text-slate-400 mt-1">or <span className="text-brand-600 font-bold dark:text-brand-400">browse local files</span></p>
                  <p className="text-[9px] text-slate-400 font-medium mt-3">Accepts CSV, JSON, XLSX files up to 25MB</p>
                </label>
              )}
            </div>

            <button
              type="submit"
              disabled={uploading || !file || !selectedSource}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-brand-600 py-3 text-xs font-bold text-white hover:bg-brand-500 disabled:bg-slate-100 disabled:text-slate-400 dark:disabled:bg-slate-900/60 transition shadow-lg shadow-brand-600/10"
            >
              {uploading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Running Calculations...
                </>
              ) : (
                <>
                  <UploadCloud className="h-4 w-4" />
                  Submit File Ingestion
                </>
              )}
            </button>

          </form>
        </div>

        {/* Upload monitor list */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-950 lg:col-span-2 flex flex-col">
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 uppercase tracking-wide flex items-center gap-1.5">
              <Database className="h-5 w-5 text-slate-400" />
              Recent File Ingestion Sessions
            </h3>
            <button 
              onClick={fetchSourcesAndSessions}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-900"
              title="Refresh"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
          </div>

          {loading ? (
            <div className="flex h-56 flex-1 items-center justify-center">
              <div className="h-6 w-6 animate-spin rounded-full border-2 border-brand-500 border-t-transparent"></div>
            </div>
          ) : sessions.length === 0 ? (
            <div className="flex h-56 flex-1 flex-col items-center justify-center text-center text-slate-400">
              <UploadCloud className="h-8 w-8 text-slate-300 dark:text-slate-700 mb-2" />
              <p className="text-xs font-bold">No ingestion runs found</p>
              <p className="text-[10px] text-slate-400 mt-1">Upload a database export file to initialize computation.</p>
            </div>
          ) : (
            <div className="overflow-x-auto border border-slate-100 rounded-lg dark:border-slate-900">
              <table className="min-w-full text-left text-xs leading-normal">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-100 text-slate-400 font-bold uppercase tracking-wider text-[10px] dark:bg-slate-900/60 dark:border-slate-800">
                    <th className="px-5 py-3.5">Session File</th>
                    <th className="px-5 py-3.5">Type</th>
                    <th className="px-5 py-3.5">Size</th>
                    <th className="px-5 py-3.5">Status</th>
                    <th className="px-5 py-3.5">Rows Ingested</th>
                    <th className="px-5 py-3.5">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {sessions.map((session) => (
                    <tr key={session.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-900/20">
                      <td className="px-5 py-3.5 font-bold text-slate-700 dark:text-slate-300 truncate max-w-44">
                        {session.file_name.split('_').slice(1).join('_') || session.file_name}
                      </td>
                      <td className="px-5 py-3.5 text-slate-400 font-medium">{session.data_source_type}</td>
                      <td className="px-5 py-3.5 text-slate-400">{(session.file_size / 1024).toFixed(1)} KB</td>
                      <td className="px-5 py-3.5">
                        <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-semibold text-[10px] ${getStatusClass(session.status)}`}>
                          {getStatusIcon(session.status)}
                          <span className="capitalize ml-0.5">{session.status.toLowerCase()}</span>
                        </span>
                      </td>
                      <td className="px-5 py-3.5 font-bold text-slate-700 dark:text-slate-300">{session.row_count} rows</td>
                      <td className="px-5 py-3.5 text-slate-400 font-medium">
                        {new Date(session.created_at).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

      </div>

    </div>
  );
};

export default Upload;
