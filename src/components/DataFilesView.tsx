import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Download, FileCode, FileSpreadsheet, FileText, FolderOpen } from 'lucide-react';
import type { DataFileRecord, LogLevel } from '../types';
import { formatBytes, parseCsvRows } from '../utils/floodMath';
import { downloadProjectFile, loadFilesManifest, loadProjectFileContent } from '../utils/apiClient';

interface DataFilesViewProps {
  onLog: (level: LogLevel, stage: string, message: string) => void;
}

export function DataFilesView({ onLog }: DataFilesViewProps) {
  const [files, setFiles] = useState<DataFileRecord[]>([]);
  const [totalBytes, setTotalBytes] = useState(0);
  const [loadingList, setLoadingList] = useState(true);
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [fileContent, setFileContent] = useState<string>('');
  const [loadingContent, setLoadingContent] = useState(false);
  const [folderFilter, setFolderFilter] = useState<'all' | 'data' | 'logs' | 'docs' | 'scripts'>('all');
  const [viewMode, setViewMode] = useState<'formatted' | 'raw'>('formatted');
  const [copiedHash, setCopiedHash] = useState(false);

  useEffect(() => {
    setLoadingList(true);
    loadFilesManifest()
      .then((data) => {
        setFiles(data.files || []);
        setTotalBytes(data.totalBytes || 0);
        if (data.files?.length) {
          setSelectedPath(data.files[0].path);
        }
      })
      .catch((err) => onLog('ERROR', 'FILES', `Failed to load file manifest: ${String(err)}`))
      .finally(() => setLoadingList(false));
  }, []);

  useEffect(() => {
    if (!selectedPath) return;
    if (selectedPath.toLowerCase().endsWith('.pptx')) {
      setFileContent('');
      setLoadingContent(false);
      return;
    }
    setLoadingContent(true);
    setViewMode('formatted');
    loadProjectFileContent(selectedPath)
      .then((content) => {
        setFileContent(content);
      })
      .catch((err) => {
        setFileContent(`Error reading file: ${String(err)}`);
        onLog('ERROR', 'FILES', `Failed to read ${selectedPath}: ${String(err)}`);
      })
      .finally(() => setLoadingContent(false));
  }, [selectedPath]);

  const filteredFiles = useMemo(
    () => (folderFilter === 'all' ? files : files.filter((f) => f.folder === folderFilter)),
    [files, folderFilter]
  );

  const selectedFile = useMemo(
    () => files.find((f) => f.path === selectedPath) || null,
    [files, selectedPath]
  );

  const parsedCsv = useMemo(() => {
    if (!selectedFile || selectedFile.format !== 'CSV' || !fileContent) return null;
    return parseCsvRows(fileContent);
  }, [selectedFile, fileContent]);

  const handleDownloadSingle = async (file: DataFileRecord) => {
    try {
      await downloadProjectFile(file.path, file.filename);
      onLog('EXPORT', 'FILE', `Downloaded ${file.path} (${formatBytes(file.sizeBytes)})`);
    } catch (err) {
      onLog('ERROR', 'FILE', `Failed to download ${file.path}: ${String(err)}`);
    }
  };

  const handleCopyHash = async (hash: string) => {
    try {
      await navigator.clipboard.writeText(hash);
      setCopiedHash(true);
      setTimeout(() => setCopiedHash(false), 1800);
    } catch {
      // Ignore clipboard failures in restricted frames
    }
  };

  const getFileIcon = (format: string) => {
    if (format === 'CSV') return <FileSpreadsheet className="w-3.5 h-3.5 text-teal-600 shrink-0" />;
    if (format === 'GEOJSON' || format === 'JSON' || format === 'MJS') {
      return <FileCode className="w-3.5 h-3.5 text-sky-600 shrink-0" />;
    }
    return <FileText className="w-3.5 h-3.5 text-slate-500 shrink-0" />;
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Top Summary Strip */}
      <div className="bg-white border border-slate-200 rounded-lg p-4">
        <h1 className="text-base font-semibold text-slate-900">Project Data Files</h1>
        <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
          {files.length} verified files · {formatBytes(totalBytes)} uncompressed · CRS EPSG:4326 · SHA-256 checksummed
        </p>
      </div>

      {/* Main File Browser + Viewer */}
      <div className="flex flex-col lg:flex-row gap-5 items-stretch">
        {/* Left Directory List */}
        <aside className="w-full lg:w-[340px] shrink-0 bg-white border border-slate-200 rounded-lg flex flex-col overflow-hidden">
          <div className="p-3 border-b border-slate-200">
            <div className="grid grid-cols-5 gap-1 p-1 bg-slate-100 rounded-md">
              {(['all', 'data', 'logs', 'docs', 'scripts'] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFolderFilter(f)}
                  className={`px-1.5 py-1 text-[11px] font-medium capitalize rounded transition-colors cursor-pointer ${
                    folderFilter === f ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-slate-100 max-h-[600px] overflow-y-auto">
            {loadingList ? (
              <div className="p-6 text-xs text-slate-500 text-center">Loading file manifest...</div>
            ) : filteredFiles.length === 0 ? (
              <div className="p-6 text-xs text-slate-500 text-center">No files in this folder.</div>
            ) : (
              filteredFiles.map((file) => {
                const active = file.path === selectedPath;
                return (
                  <button
                    key={file.path}
                    type="button"
                    onClick={() => {
                      setSelectedPath(file.path);
                      onLog('INFO', 'FILES', `Opened preview for ${file.path}`);
                    }}
                    className={`w-full text-left px-3.5 py-2.5 flex flex-col gap-0.5 transition-colors cursor-pointer ${
                      active ? 'bg-sky-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {getFileIcon(file.format)}
                      <span
                        className={`text-xs font-mono truncate ${
                          active ? 'font-semibold text-sky-900' : 'font-medium text-slate-800'
                        }`}
                      >
                        {file.filename}
                      </span>
                    </div>
                    <div className="pl-5.5 text-[11px] font-mono tabular-nums text-slate-500 flex items-center gap-1.5">
                      <span>{file.folder}/</span>
                      <span aria-hidden="true">·</span>
                      <span>{file.format}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatBytes(file.sizeBytes)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{file.records} rows</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Right File Inspector Stage */}
        <section className="flex-1 min-w-0 bg-white border border-slate-200 rounded-lg flex flex-col overflow-hidden">
          {!selectedFile ? (
            <div className="p-10 flex flex-col items-center justify-center text-slate-500 gap-2">
              <FolderOpen className="w-6 h-6 text-slate-400" />
              <span className="text-sm">Select a dataset or log file to inspect its contents.</span>
            </div>
          ) : (
            <>
              <div className="p-4 border-b border-slate-200 flex flex-col gap-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold font-mono text-slate-900 truncate">
                      {selectedFile.path}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">{selectedFile.description}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {selectedFile.format === 'CSV' && (
                      <div className="flex p-0.5 bg-slate-100 rounded-md">
                        <button
                          type="button"
                          onClick={() => setViewMode('formatted')}
                          className={`px-2.5 py-1 text-xs font-medium rounded cursor-pointer ${
                            viewMode === 'formatted' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                          }`}
                        >
                          Table
                        </button>
                        <button
                          type="button"
                          onClick={() => setViewMode('raw')}
                          className={`px-2.5 py-1 text-xs font-medium rounded cursor-pointer ${
                            viewMode === 'raw' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                          }`}
                        >
                          Raw
                        </button>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDownloadSingle(selectedFile)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-sky-700 hover:bg-sky-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download {selectedFile.format}</span>
                    </button>
                  </div>
                </div>

                {/* Metadata hairline bar */}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono tabular-nums text-slate-500 pt-2 border-t border-slate-100">
                  <span>Size: {formatBytes(selectedFile.sizeBytes)}</span>
                  <span>Records: {selectedFile.records}</span>
                  <span>CRS: {selectedFile.crs}</span>
                  <button
                    type="button"
                    onClick={() => handleCopyHash(selectedFile.sha256)}
                    className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900 cursor-pointer"
                    title="Copy full SHA-256 checksum"
                  >
                    <span>SHA-256: {selectedFile.sha256.slice(0, 16)}...</span>
                    {copiedHash ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                  </button>
                </div>
              </div>

              {/* Preview Body */}
              <div className="flex-1 overflow-auto max-h-[540px] bg-slate-50/60">
                {selectedFile.format === 'PPTX' ? (
                  <div className="p-10 flex flex-col items-center justify-center text-center gap-3">
                    <FileText className="w-8 h-8 text-sky-600" />
                    <div className="text-sm font-semibold text-slate-900">
                      PowerPoint Presentation Deck (9 Slides, Widescreen 16:9)
                    </div>
                    <p className="text-xs text-slate-500 max-w-md leading-relaxed">
                      Includes real Copernicus DEM &amp; GloFAS charts, methodology equations, study basin comparison tables, pipeline log excerpt, and a blank square box reserved at the bottom-right corner of every slide.
                    </p>
                    <button
                      type="button"
                      onClick={() => handleDownloadSingle(selectedFile)}
                      className="mt-2 inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-sky-700 hover:bg-sky-800 rounded-md transition-colors cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download Presentation (.PPTX)</span>
                    </button>
                  </div>
                ) : loadingContent ? (
                  <div className="p-8 text-xs text-slate-500 text-center">Loading file content...</div>
                ) : selectedFile.format === 'CSV' && viewMode === 'formatted' && parsedCsv ? (
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="sticky top-0 bg-slate-100 border-b border-slate-200 z-10">
                      <tr>
                        {parsedCsv.headers.map((h) => (
                          <th key={h} className="px-3 py-2 font-mono font-semibold text-slate-700 whitespace-nowrap">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 bg-white">
                      {parsedCsv.rows.slice(0, 200).map((row, rIdx) => (
                        <tr key={rIdx} className="hover:bg-slate-50">
                          {row.map((cell, cIdx) => (
                            <td
                              key={cIdx}
                              className="px-3 py-1.5 font-mono tabular-nums text-slate-700 whitespace-nowrap"
                            >
                              {cell}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <pre className="p-4 text-[11.5px] leading-relaxed font-mono text-slate-800 whitespace-pre overflow-x-auto">
                    {fileContent.length > 85000
                      ? `${fileContent.slice(0, 85000)}\n\n... [Preview truncated at 85 KB — click Download ${selectedFile.format} for full ${formatBytes(selectedFile.sizeBytes)} file]`
                      : fileContent}
                  </pre>
                )}
              </div>
              {selectedFile.format === 'CSV' && viewMode === 'formatted' && parsedCsv && parsedCsv.rows.length > 200 && (
                <div className="px-4 py-2 border-t border-slate-200 bg-white text-[11px] text-slate-500 font-mono">
                  Showing first 200 of {parsedCsv.rows.length} rows — switch to Raw or download CSV for all rows.
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}
