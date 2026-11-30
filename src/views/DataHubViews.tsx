import React, { useEffect, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  Database,
  FileSpreadsheet,
  History,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Upload,
  Wrench,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiRequest } from '../lib/api';
import type { ViewId } from '../types/bizmind';

interface DatasetRecord {
  id: string;
  name: string;
  source_type: string;
  domain: string;
  file_size_bytes: number;
  row_count: number;
  column_count: number;
  current_version: number;
  quality_score: number;
  status: string;
  sql_table_name: string;
  uploaded_by: string;
  created_at: string;
}

export function DataHubViews({
  mode,
  onNavigate,
}: {
  mode: 'management' | 'upload' | 'preview' | 'quality';
  onNavigate: (v: ViewId) => void;
}) {
  const { activeWorkspace } = useAuth();
  const { addToast } = useToast();
  const [datasets, setDatasets] = useState<DatasetRecord[]>([]);
  const [sources, setSources] = useState<Array<{ id: string; name: string; type: string; status: string; last_sync_at: string }>>([]);
  const [selectedDatasetId, setSelectedDatasetId] = useState<string>('');
  const [previewData, setPreviewData] = useState<{
    dataset: DatasetRecord;
    rows: Record<string, unknown>[];
    versions: Array<{ id: string; version_number: number; row_count: number; quality_score: number; change_summary: string; created_at: string }>;
    profile: {
      qualityScore: number;
      duplicateRowCount: number;
      missingCellsTotal: number;
      outlierCellsTotal: number;
      dateFormatIssues: number;
      inconsistentCategoryIssues: number;
      columns: Array<{ name: string; inferredType: string; missingCount: number; uniqueCount: number; outlierCount: number }>;
      recommendations: Array<{ operation: string; targetColumn?: string; reason: string; estimatedImpact: string }>;
    };
    cleaningHistory: Array<{ id: string; before_score: number; after_score: number; rows_affected: number; created_at: string }>;
  } | null>(null);

  const [searchRow, setSearchRow] = useState('');
  const [uploadDomain, setUploadDomain] = useState('sales');
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [selectedOps, setSelectedOps] = useState<string[]>(['drop_duplicates', 'normalize_case', 'standardize_dates', 'fill_nulls']);
  const [cleaningDiff, setCleaningDiff] = useState<{ beforeScore: number; afterScore: number; rowsAffected: number } | null>(null);
  const [sourceModal, setSourceModal] = useState(false);
  const [srcName, setSrcName] = useState('');
  const [srcType, setSrcType] = useState('PostgreSQL');
  const [srcEndpoint, setSrcEndpoint] = useState('');

  const loadHub = async () => {
    if (!activeWorkspace) return;
    const res = await apiRequest<{ datasets: DatasetRecord[]; sources: typeof sources }>(`/api/v1/datasets/${activeWorkspace.id}`);
    setDatasets(res.datasets || []);
    setSources(res.sources || []);
    if (res.datasets?.length && !res.datasets.some((d) => d.id === selectedDatasetId)) {
      // For Data Quality view, prefer dataset needing cleaning if present
      const needsClean = res.datasets.find((d) => d.quality_score < 90);
      setSelectedDatasetId((mode === 'quality' && needsClean ? needsClean.id : res.datasets[0].id));
    }
  };

  useEffect(() => {
    loadHub();
  }, [activeWorkspace?.id, mode]);

  useEffect(() => {
    if (!activeWorkspace || !selectedDatasetId) {
      setPreviewData(null);
      return;
    }
    apiRequest<typeof previewData>(`/api/v1/datasets/${activeWorkspace.id}/${selectedDatasetId}/preview`)
      .then(setPreviewData)
      .catch(() => setPreviewData(null));
  }, [activeWorkspace?.id, selectedDatasetId]);

  const handleFileUpload = async (file: File) => {
    if (!activeWorkspace) return;
    setUploading(true);
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('domain', uploadDomain);
      form.append('name', file.name);
      const res = await apiRequest<{ datasetId: string; rowCount: number }>(`/api/v1/datasets/${activeWorkspace.id}/upload`, {
        method: 'POST',
        body: form,
      });
      addToast('Dataset Imported', `${file.name} (${res.rowCount} rows) profiled and indexed.`, 'success');
      await loadHub();
      setSelectedDatasetId(res.datasetId);
      onNavigate('data-preview');
    } catch (err) {
      addToast('Upload failed', err instanceof Error ? err.message : 'Unable to parse file', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleUploadSampleCsv = async () => {
    if (!activeWorkspace) return;
    setUploading(true);
    try {
      const csv = [
        'period,region,category,channel,orders,revenue_usd,cogs_usd,marketing_spend_usd,operating_expense_usd,new_customers,repeat_customers',
        '2026-06,North America,Enterprise SaaS,Direct Sales,180,108000,24000,14000,22000,62,118',
        '2026-07,North America,Enterprise SaaS,Direct Sales,195,118500,26000,15500,23500,68,127',
        '2026-08,EMEA,Smart Hardware,Partner Channel,142,84200,32000,11500,19000,48,94',
        '2026-09,APAC,Analytics Add-ons,Self-Serve Web,210,98700,21000,12400,20100,79,131',
        '2026-10,North America,Enterprise SaaS,Direct Sales,224,138800,29500,16800,25000,82,142',
        '2026-11,EMEA,Enterprise SaaS,Direct Sales,238,149200,31000,17900,26200,88,150',
      ].join('\n');
      const res = await apiRequest<{ datasetId: string; rowCount: number }>(`/api/v1/datasets/${activeWorkspace.id}/upload`, {
        method: 'POST',
        body: JSON.stringify({ fileName: 'q3_q4_revenue_upload.csv', rawContent: csv, domain: 'sales' }),
      });
      addToast('CSV Uploaded', `Imported ${res.rowCount} rows into live SQL table.`, 'success');
      await loadHub();
      setSelectedDatasetId(res.datasetId);
      onNavigate('data-preview');
    } catch (err) {
      addToast('Upload failed', err instanceof Error ? err.message : 'Error', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleApplyCleaning = async () => {
    if (!activeWorkspace || !selectedDatasetId || selectedOps.length === 0) return;
    try {
      const res = await apiRequest<{
        newVersion: number; beforeScore: number; afterScore: number; rowsAffected: number;
      }>(`/api/v1/data-quality/${activeWorkspace.id}/${selectedDatasetId}/clean`, {
        method: 'POST',
        body: JSON.stringify({ operations: selectedOps.map((op) => ({ operation: op })) }),
      });
      setCleaningDiff({ beforeScore: res.beforeScore, afterScore: res.afterScore, rowsAffected: res.rowsAffected });
      addToast('Cleaning Applied', `Quality score improved from ${res.beforeScore}% to ${res.afterScore}% (v${res.newVersion}).`, 'success');
      await loadHub();
      const updated = await apiRequest<typeof previewData>(`/api/v1/datasets/${activeWorkspace.id}/${selectedDatasetId}/preview`);
      setPreviewData(updated);
    } catch (err) {
      addToast('Cleaning failed', err instanceof Error ? err.message : 'Error', 'error');
    }
  };

  const handleRollback = async (ver: number) => {
    if (!activeWorkspace || !selectedDatasetId) return;
    try {
      await apiRequest(`/api/v1/data-quality/${activeWorkspace.id}/${selectedDatasetId}/rollback`, {
        method: 'POST',
        body: JSON.stringify({ targetVersion: ver }),
      });
      addToast('Rolled Back', `Restored dataset to version v${ver}.`, 'info');
      await loadHub();
      const updated = await apiRequest<typeof previewData>(`/api/v1/datasets/${activeWorkspace.id}/${selectedDatasetId}/preview`);
      setPreviewData(updated);
    } catch (err) {
      addToast('Rollback failed', err instanceof Error ? err.message : 'Error', 'error');
    }
  };

  const handleArchive = async (dsId: string) => {
    if (!activeWorkspace) return;
    try {
      await apiRequest(`/api/v1/datasets/${activeWorkspace.id}/${dsId}`, { method: 'DELETE' });
      addToast('Archived', 'Dataset moved to archive.', 'info');
      await loadHub();
    } catch (err) {
      addToast('Failed', err instanceof Error ? err.message : 'Error', 'error');
    }
  };

  const handleAddSource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspace) return;
    try {
      await apiRequest(`/api/v1/data-sources/${activeWorkspace.id}`, {
        method: 'POST',
        body: JSON.stringify({ name: srcName, type: srcType, config: { endpoint: srcEndpoint } }),
      });
      setSourceModal(false);
      setSrcName('');
      setSrcEndpoint('');
      addToast('Connector Added', `${srcName} (${srcType}) connected.`, 'success');
      await loadHub();
    } catch (err) {
      addToast('Failed', err instanceof Error ? err.message : 'Error', 'error');
    }
  };

  const filteredRows = (previewData?.rows || []).filter((r) =>
    !searchRow.trim() ? true : JSON.stringify(r).toLowerCase().includes(searchRow.toLowerCase())
  );
  const cols = previewData?.rows?.[0] ? Object.keys(previewData.rows[0]) : [];

  return (
    <div className="space-y-6">
      {/* Sub-navigation Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold">
            {mode === 'management' && 'Data Management Hub'}
            {mode === 'upload' && 'Data Ingestion & Upload'}
            {mode === 'preview' && 'Dataset Preview & Schema'}
            {mode === 'quality' && 'AI Data Quality & Deterministic Cleaning'}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Schema inference, version history, lineage tracking, and deterministic Pandas-equivalent preprocessing.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-[#141D31] border border-slate-200 dark:border-slate-800">
          {[
            { id: 'data-management' as ViewId, label: 'Catalog', active: mode === 'management' },
            { id: 'data-upload' as ViewId, label: 'Upload', active: mode === 'upload' },
            { id: 'data-preview' as ViewId, label: 'Preview', active: mode === 'preview' },
            { id: 'data-quality' as ViewId, label: 'Quality & Clean', active: mode === 'quality' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => onNavigate(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                tab.active ? 'bg-white dark:bg-[#19243A] text-slate-900 dark:text-white shadow-xs' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Mode 1: Management Catalog */}
      {mode === 'management' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-500">{datasets.length} dataset(s) · {sources.length} external source(s)</div>
            <div className="flex items-center gap-2">
              <button onClick={() => setSourceModal(true)} className="px-3.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 text-xs font-medium flex items-center gap-1.5">
                <Plus className="w-3.5 h-3.5" /> Add Data Source
              </button>
              <button onClick={() => onNavigate('data-upload')} className="px-3.5 py-2 rounded-md bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-1.5">
                <Upload className="w-3.5 h-3.5" /> Upload Dataset
              </button>
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141D31] overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-3 px-4 font-medium">Dataset Name</th>
                  <th className="py-3 px-4 font-medium">Format</th>
                  <th className="py-3 px-4 font-medium text-right">Rows</th>
                  <th className="py-3 px-4 font-medium text-right">Cols</th>
                  <th className="py-3 px-4 font-medium text-right">Quality</th>
                  <th className="py-3 px-4 font-medium">Version</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {datasets.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50 dark:hover:bg-[#19243A]/50">
                    <td className="py-3 px-4 font-medium">{d.name}</td>
                    <td className="py-3 px-4 font-mono">{d.source_type}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{d.row_count.toLocaleString()}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{d.column_count}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{d.quality_score}%</td>
                    <td className="py-3 px-4 font-mono">v{d.current_version}</td>
                    <td className="py-3 px-4">{d.status}</td>
                    <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                      <button onClick={() => { setSelectedDatasetId(d.id); onNavigate('data-preview'); }} className="text-indigo-500 hover:underline">Preview</button>
                      <button onClick={() => { setSelectedDatasetId(d.id); onNavigate('data-quality'); }} className="text-cyan-500 hover:underline">Clean</button>
                      <button onClick={() => handleArchive(d.id)} className="text-slate-400 hover:text-red-500" title="Archive"><Archive className="w-3.5 h-3.5 inline" /></button>
                    </td>
                  </tr>
                ))}
                {datasets.length === 0 && (
                  <tr><td colSpan={8} className="py-8 text-center text-slate-500">No datasets in this workspace yet. Upload a CSV, Excel, JSON, or PDF file.</td></tr>
                )}
              </tbody>
            </table>
          </div>

          {sources.length > 0 && (
            <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141D31]">
              <h3 className="font-display text-sm font-semibold mb-3">Connected Data Sources</h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {sources.map((s) => (
                  <div key={s.id} className="p-3 rounded-md border border-slate-200 dark:border-slate-800 text-xs">
                    <p className="font-semibold">{s.name}</p>
                    <p className="text-slate-500 mt-0.5">{s.type} · {s.status}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Mode 2: Drag & Drop Upload */}
      {mode === 'upload' && (
        <div className="max-w-2xl space-y-5">
          <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141D31]">
            <label className="block text-xs font-medium mb-1.5">Business Domain Classification</label>
            <select value={uploadDomain} onChange={(e) => setUploadDomain(e.target.value)} className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1020] text-sm">
              {['sales', 'finance', 'customer', 'inventory', 'marketing', 'hr', 'cross_functional'].map((dom) => (
                <option key={dom} value={dom}>{dom.replace('_', ' ').toUpperCase()}</option>
              ))}
            </select>
          </div>

          <label
            onDragOver={(e) => { e.preventDefault(); setDragActive(true); }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              const f = e.dataTransfer.files?.[0];
              if (f) handleFileUpload(f);
            }}
            className={`flex flex-col items-center justify-center p-12 rounded-xl border-2 border-dashed cursor-pointer transition-colors ${
              dragActive
                ? 'border-indigo-500 bg-indigo-500/10'
                : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-[#141D31] hover:border-indigo-500'
            }`}
          >
            <Upload className="w-9 h-9 text-indigo-500 mb-3" />
            <p className="font-display text-base font-semibold">
              {uploading ? 'Parsing, profiling & indexing SQL table...' : 'Drop CSV, Excel (.xlsx), JSON, or PDF here'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Maximum file size 15 MB · Automatic schema & quality scoring</p>
            <input
              type="file"
              accept=".csv,.xlsx,.xls,.json,.pdf,.tsv"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleFileUpload(f);
              }}
            />
          </label>

          <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141D31] flex items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold">Need a structured test CSV immediately?</p>
              <p className="text-xs text-slate-500">Uploads a 6-period multi-region sales ledger directly into this workspace.</p>
            </div>
            <button onClick={handleUploadSampleCsv} disabled={uploading} className="px-3.5 py-2 rounded-md border border-indigo-500 text-indigo-500 hover:bg-indigo-500/10 text-xs font-semibold whitespace-nowrap">
              Upload 6-Period Sample CSV
            </button>
          </div>
        </div>
      )}

      {/* Mode 3 & 4 Dataset Selector */}
      {(mode === 'preview' || mode === 'quality') && (
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={selectedDatasetId}
            onChange={(e) => setSelectedDatasetId(e.target.value)}
            className="px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#141D31] text-sm font-medium"
          >
            {datasets.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} (v{d.current_version} · {d.quality_score}% quality)
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Mode 3: Data Preview */}
      {mode === 'preview' && previewData && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                value={searchRow}
                onChange={(e) => setSearchRow(e.target.value)}
                placeholder="Filter rows..."
                className="w-full pl-9 pr-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#141D31] text-xs"
              />
            </div>
            <span className="text-xs font-mono text-slate-500">
              SQL Table: {previewData.dataset.sql_table_name} · Showing {filteredRows.length} of {previewData.dataset.row_count} rows
            </span>
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141D31] overflow-x-auto max-h-[420px]">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-slate-100 dark:bg-[#19243A] border-b border-slate-200 dark:border-slate-700">
                <tr>
                  {cols.map((c) => <th key={c} className="py-2.5 px-3 font-mono font-medium whitespace-nowrap">{c}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredRows.slice(0, 60).map((row, idx) => (
                  <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-[#19243A]/40">
                    {cols.map((c) => (
                      <td key={c} className="py-2 px-3 font-mono tabular-nums whitespace-nowrap">
                        {row[c] === null || row[c] === undefined ? <span className="text-amber-500">NULL</span> : String(row[c])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141D31]">
              <h3 className="font-display text-sm font-semibold mb-3 flex items-center gap-2"><FileSpreadsheet className="w-4 h-4 text-indigo-500" /> Inferred Column Schema</h3>
              <div className="space-y-1.5 text-xs">
                {previewData.profile.columns.map((c) => (
                  <div key={c.name} className="flex items-center justify-between py-1 border-b border-slate-100 dark:border-slate-800/70">
                    <span className="font-mono font-medium">{c.name}</span>
                    <span className="text-slate-500">{c.inferredType} · {c.uniqueCount} unique · {c.missingCount} null</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141D31]">
              <h3 className="font-display text-sm font-semibold mb-3 flex items-center gap-2"><History className="w-4 h-4 text-cyan-500" /> Version Lineage</h3>
              <div className="space-y-2 text-xs">
                {previewData.versions.map((v) => (
                  <div key={v.id} className="p-2.5 rounded border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                    <div>
                      <p className="font-mono font-semibold">v{v.version_number} · Quality {v.quality_score}% · {v.row_count} rows</p>
                      <p className="text-slate-500 mt-0.5">{v.change_summary}</p>
                    </div>
                    {v.version_number !== previewData.dataset.current_version && (
                      <button onClick={() => handleRollback(v.version_number)} className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-[#19243A] flex items-center gap-1">
                        <RotateCcw className="w-3 h-3" /> Rollback
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Mode 4: Data Quality & Deterministic Cleaning */}
      {mode === 'quality' && previewData && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            {[
              { label: 'Quality Score', val: `${previewData.profile.qualityScore}%` },
              { label: 'Missing Cells', val: previewData.profile.missingCellsTotal },
              { label: 'Duplicate Rows', val: previewData.profile.duplicateRowCount },
              { label: 'Casing Variants', val: previewData.profile.inconsistentCategoryIssues },
              { label: 'Date / Outlier Issues', val: previewData.profile.dateFormatIssues + previewData.profile.outlierCellsTotal },
            ].map((m) => (
              <div key={m.label} className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141D31]">
                <p className="text-xs text-slate-500">{m.label}</p>
                <p className="font-display text-2xl font-bold mt-1 tabular-nums">{m.val}</p>
              </div>
            ))}
          </div>

          {cleaningDiff && (
            <div className="p-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-xs flex items-center justify-between">
              <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-300 font-medium">
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  Before vs. After Cleaning: Quality improved from {cleaningDiff.beforeScore}% → {cleaningDiff.afterScore}% ({cleaningDiff.rowsAffected} cells/rows standardized).
                </span>
              </div>
              <button onClick={() => onNavigate('data-preview')} className="underline font-medium">Inspect Cleaned Table</button>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="p-5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141D31] space-y-4">
              <h3 className="font-display text-sm font-semibold flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-500" /> Recommended Deterministic Transforms
              </h3>
              <div className="space-y-2.5 text-xs">
                {[
                  { op: 'drop_duplicates', label: 'Remove duplicate records (preserves first valid key)' },
                  { op: 'normalize_case', label: 'Normalize inconsistent category casing (Title Case)' },
                  { op: 'standardize_dates', label: 'Standardize slash dates (YYYY/MM/DD → YYYY-MM-DD)' },
                  { op: 'fill_nulls', label: 'Impute missing numeric values with median / text fallback' },
                  { op: 'cap_outliers', label: 'Winsorize statistical IQR outliers cleanly' },
                ].map((item) => (
                  <label key={item.op} className="flex items-center gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedOps.includes(item.op)}
                      onChange={(e) =>
                        setSelectedOps((prev) =>
                          e.target.checked ? [...prev, item.op] : prev.filter((x) => x !== item.op)
                        )
                      }
                      className="rounded border-slate-400"
                    />
                    <span>{item.label}</span>
                  </label>
                ))}
              </div>
              <button
                onClick={handleApplyCleaning}
                className="px-4 py-2 rounded-md bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center gap-2"
              >
                <Wrench className="w-3.5 h-3.5" /> Apply Approved Cleaning Operations
              </button>
            </div>

            <div className="p-5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#141D31] space-y-3">
              <h3 className="font-display text-sm font-semibold">Detected Quality Findings</h3>
              <div className="space-y-2 text-xs">
                {previewData.profile.recommendations.map((rec, i) => (
                  <div key={i} className="p-2.5 rounded border border-slate-200 dark:border-slate-800">
                    <p className="font-medium">{rec.reason}</p>
                    <p className="text-slate-500 mt-0.5">{rec.operation} · Impact: {rec.estimatedImpact}</p>
                  </div>
                ))}
                {previewData.profile.recommendations.length === 0 && (
                  <p className="text-emerald-500">All quality checks passed with zero blocking anomalies.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Data Source Modal */}
      {sourceModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60">
          <form onSubmit={handleAddSource} className="w-full max-w-md p-6 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#141D31] space-y-4">
            <h3 className="font-display text-base font-semibold">Connect External Data Source</h3>
            <input required value={srcName} onChange={(e) => setSrcName(e.target.value)} placeholder="Production Orders DB" className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1020] text-sm" />
            <select value={srcType} onChange={(e) => setSrcType(e.target.value)} className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1020] text-sm">
              {['PostgreSQL', 'REST API', 'Google Sheets', 'Snowflake', 'S3 Bucket'].map((t) => <option key={t}>{t}</option>)}
            </select>
            <input required value={srcEndpoint} onChange={(e) => setSrcEndpoint(e.target.value)} placeholder="https://api.example.com/v1/orders" className="w-full px-3 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0B1020] text-sm" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setSourceModal(false)} className="px-3.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 text-xs">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-md bg-indigo-600 text-white text-xs font-semibold">Save Connector</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
