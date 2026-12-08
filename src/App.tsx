import React, { useState, useEffect, useMemo } from 'react';
import {
  FileText,
  Upload,
  Search,
  Filter,
  Grid,
  List,
  Plus,
  Trash2,
  Download,
  Eye,
  ShieldCheck,
  LogOut,
  LogIn,
  FileSpreadsheet,
  FileCode,
  FileImage,
  Folder,
  Tag,
  Building2,
  DollarSign,
  AlertCircle,
  CheckCircle2,
  Clock,
  Archive,
  X,
  ArrowUpDown,
  FileArchive,
  Lock,
  ExternalLink,
  RefreshCw,
  Copy,
  Check,
  FileDown,
  UserPlus,
  Mail,
  KeyRound,
  User
} from 'lucide-react';

// --- GOOGLE APPS SCRIPT WEB APP URL (GOOGLE DRIVE BACKEND) ---
const APPS_SCRIPT_URL =
  'https://script.google.com/macros/s/AKfycbxnEFL_EeJCUA7NCtKULWih-6wtWoLIJH9y26sShOJA7Oc-eyht0jGocgN7ba8B0yUP/exec';

const CATEGORIES = [
  'Kontrak / Perjanjian',
  'Purchase Order (PO)',
  'Invoice / Faktur',
  'Vendor Proposal',
  'RFQ / RFP',
  'BAST'
];

const STATUS_LIST = ['Approved', 'Pending Review', 'Draft', 'Archived'];

// Helper untuk memetakan baris data dari Google Sheets ke format portal
const mapSheetRowToDoc = (row: any) => {
  let meta: any = {};
  if (row.description && typeof row.description === 'string' && row.description.trim().startsWith('{')) {
    try {
      meta = JSON.parse(row.description);
    } catch {
      meta = { notes: row.description };
    }
  } else {
    meta = { notes: row.description || '' };
  }

  const fileName = row.fileName || 'document';
  const ext = fileName.includes('.') ? fileName.split('.').pop().toLowerCase() : (row.fileType || 'pdf');

  return {
    id: String(row.id || ''),
    title: row.title || fileName,
    fileName,
    fileSize: Number(row.fileSize) || 0,
    fileType: ext,
    category: row.category || 'Kontrak / Perjanjian',
    refNumber: meta.refNumber || '-',
    vendor: meta.vendor || '-',
    amount: Number(meta.amount) || 0,
    docDate: meta.docDate || (row.uploadedAt ? String(row.uploadedAt).split('T')[0] : ''),
    uploadDate: row.uploadedAt || new Date().toISOString(),
    uploaderName: row.uploadedBy || 'Procurement Officer',
    uploaderEmail: meta.uploaderEmail || '',
    uploaderId: 'drive-user',
    status: meta.status || 'Pending Review',
    notes: meta.notes || '',
    tags: Array.isArray(meta.tags) ? meta.tags : [row.category || 'Dokumen'],
    fileUrl: row.fileUrl || '',
    driveFileId: row.driveFileId || ''
  };
};

export default function App() {
  // Auth State
  const [user, setUser] = useState<any>(null);
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [authForm, setAuthForm] = useState({ email: '', password: '', name: '' });
  const [authError, setAuthError] = useState('');

  // Main Documents State
  const [documents, setDocuments] = useState<any[]>([]);
  const [isLoadingDocs, setIsLoadingDocs] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedStatus, setSelectedStatus] = useState('All');
  const [sortBy, setSortBy] = useState('date-desc');
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table');

  // Modals & Active Selections
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [detailModalOpen, setDetailModalOpen] = useState(false);
  const [selectedDoc, setSelectedDoc] = useState<any>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
  const [toastMessage, setToastMessage] = useState<{ msg: string; type: string } | null>(null);

  // Upload Form State
  const [uploadProgress, setUploadProgress] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [uploadForm, setUploadForm] = useState<{
    title: string;
    category: string;
    refNumber: string;
    vendor: string;
    amount: string;
    docDate: string;
    notes: string;
    status: string;
    tagsInput: string;
    file: File | null;
  }>({
    title: '',
    category: 'Kontrak / Perjanjian',
    refNumber: '',
    vendor: '',
    amount: '',
    docDate: new Date().toISOString().split('T')[0],
    notes: '',
    status: 'Pending Review',
    tagsInput: '',
    file: null
  });

  // --- LOAD SAVED USER ---
  useEffect(() => {
    const savedUser = localStorage.getItem('procurement_user');
    if (savedUser) {
      try {
        const parsed = JSON.parse(savedUser);
        if (parsed && !parsed.isAnonymous) {
          setUser(parsed);
        }
      } catch {}
    }
  }, []);

  // --- FETCH DOCUMENTS FROM GOOGLE DRIVE / SHEETS (HANYA SETELAH LOGIN) ---
  const fetchDocumentsFromDrive = async (showNotification = false) => {
    setIsLoadingDocs(true);
    try {
      const response = await fetch(`${APPS_SCRIPT_URL}?t=${Date.now()}`);
      const result = await response.json();
      if (result.status === 'success' && Array.isArray(result.data)) {
        const mapped = result.data.map(mapSheetRowToDoc);
        setDocuments(mapped);
        localStorage.setItem('procurement_drive_cache', JSON.stringify(mapped));
        setLastSyncedAt(
          new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
        );
        if (showNotification) {
          showToast('Data berhasil disinkronkan dengan Google Drive.');
        }
      }
    } catch (err) {
      console.error('Gagal mengambil data dari Google Drive:', err);
      const cached = localStorage.getItem('procurement_drive_cache');
      if (cached) {
        try {
          setDocuments(JSON.parse(cached));
        } catch {}
      }
      if (showNotification) {
        showToast('Gagal menyinkronkan data. Periksa koneksi internet Anda.', 'error');
      }
    } finally {
      setIsLoadingDocs(false);
    }
  };

  useEffect(() => {
    if (user && !user.isAnonymous) {
      fetchDocumentsFromDrive(false);
    }
  }, [user]);

  // Toast Helper
  const showToast = (msg: string, type = 'success') => {
    setToastMessage({ msg, type });
    setTimeout(() => {
      setToastMessage(null);
    }, 4500);
  };

  // Handlers for Authentication
  const handleAuthSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (!authForm.email.trim()) {
      setAuthError('Email perusahaan wajib diisi.');
      return;
    }
    if (!authForm.password || authForm.password.length < 4) {
      setAuthError('Kata sandi minimal 4 karakter.');
      return;
    }
    if (authMode === 'signup' && !authForm.name.trim()) {
      setAuthError('Nama lengkap wajib diisi.');
      return;
    }

    const loggedUser = {
      uid: 'user-' + Date.now(),
      email: authForm.email.trim(),
      displayName: authForm.name.trim() || authForm.email.trim().split('@')[0],
      isAnonymous: false
    };
    setUser(loggedUser);
    localStorage.setItem('procurement_user', JSON.stringify(loggedUser));
    setAuthForm({ email: '', password: '', name: '' });
    showToast(`Selamat datang, ${loggedUser.displayName}!`);
  };

  const handleLogout = () => {
    setUser(null);
    setDocuments([]);
    setDetailModalOpen(false);
    setUploadModalOpen(false);
    localStorage.removeItem('procurement_user');
    showToast('Anda telah keluar dari portal.', 'info');
  };

  // Upload Form Handlers
  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (selectedFile) {
      processSelectedFile(selectedFile);
    }
  };

  const processSelectedFile = (file: File) => {
    if (file.size > 25 * 1024 * 1024) {
      showToast('Ukuran file maksimal 25 MB.', 'error');
      return;
    }
    const nameWithoutExt = file.name.substring(0, file.name.lastIndexOf('.')) || file.name;
    setUploadForm(prev => ({
      ...prev,
      file,
      title: prev.title || nameWithoutExt
    }));
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processSelectedFile(e.dataTransfer.files[0]);
    }
  };

  // Helper konversi file ke Base64
  const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = reader.result as string;
        resolve(result.split(',')[1]);
      };
      reader.onerror = () => reject(new Error('Gagal membaca file dari perangkat.'));
      reader.readAsDataURL(file);
    });
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uploadForm.file) {
      showToast('Harap pilih berkas yang akan diunggah ke Google Drive!', 'error');
      return;
    }
    if (!uploadForm.title || !uploadForm.vendor || !uploadForm.refNumber) {
      showToast('Harap lengkapi semua field utama (Judul, Vendor, No. Ref)', 'error');
      return;
    }

    setIsUploading(true);
    setUploadProgress(20);

    try {
      const fileBase64 = await fileToBase64(uploadForm.file);
      setUploadProgress(50);

      const parsedTags = uploadForm.tagsInput
        ? uploadForm.tagsInput.split(',').map(t => t.trim()).filter(Boolean)
        : [uploadForm.category];

      const descriptionPayload = JSON.stringify({
        notes: uploadForm.notes,
        refNumber: uploadForm.refNumber,
        vendor: uploadForm.vendor,
        amount: uploadForm.amount ? parseFloat(uploadForm.amount) : 0,
        docDate: uploadForm.docDate,
        status: uploadForm.status,
        tags: parsedTags,
        uploaderEmail: user?.email || ''
      });

      const payload = {
        action: 'upload',
        title: uploadForm.title,
        category: uploadForm.category,
        description: descriptionPayload,
        fileName: uploadForm.file.name,
        fileSize: uploadForm.file.size,
        fileType: uploadForm.file.type || 'application/octet-stream',
        fileBase64,
        uploadedBy: user?.displayName || user?.email?.split('@')[0] || 'Procurement User'
      };

      setUploadProgress(75);

      const response = await fetch(APPS_SCRIPT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload)
      });

      const result = await response.json();
      setUploadProgress(100);

      if (result.status === 'success' && result.data) {
        const createdDoc = mapSheetRowToDoc(result.data);
        setDocuments(prev => {
          const updated = [createdDoc, ...prev];
          localStorage.setItem('procurement_drive_cache', JSON.stringify(updated));
          return updated;
        });

        setUploadModalOpen(false);
        setUploadForm({
          title: '',
          category: 'Kontrak / Perjanjian',
          refNumber: '',
          vendor: '',
          amount: '',
          docDate: new Date().toISOString().split('T')[0],
          notes: '',
          status: 'Pending Review',
          tagsInput: '',
          file: null
        });
        showToast('Berkas berhasil diunggah ke Google Drive!');
      } else {
        throw new Error(result.message || 'Gagal mengunggah ke Google Drive.');
      }
    } catch (err: any) {
      console.error('Upload error:', err);
      showToast(err.message || 'Terjadi kesalahan saat mengunggah ke Google Drive.', 'error');
    } finally {
      setIsUploading(false);
      setUploadProgress(0);
    }
  };

  const handleDeleteDocument = async (docId: string) => {
    if (!window.confirm('Apakah Anda yakin ingin menghapus dokumen ini dari Google Drive & portal?')) {
      return;
    }

    const targetDoc = documents.find(d => d.id === docId);

    if (targetDoc?.driveFileId) {
      try {
        showToast('Menghapus berkas dari Google Drive...', 'info');
        await fetch(APPS_SCRIPT_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({ action: 'delete', id: docId })
        });
      } catch (err) {
        console.error('Delete Drive error:', err);
      }
    }

    const updated = documents.filter(d => d.id !== docId);
    setDocuments(updated);
    localStorage.setItem('procurement_drive_cache', JSON.stringify(updated));
    setDetailModalOpen(false);
    showToast('Dokumen telah berhasil dihapus.', 'info');
  };

  const handleUpdateStatus = async (docId: string, newStatus: string) => {
    const updatedDocs = documents.map(d => (d.id === docId ? { ...d, status: newStatus } : d));
    setDocuments(updatedDocs);
    localStorage.setItem('procurement_drive_cache', JSON.stringify(updatedDocs));
    if (selectedDoc && selectedDoc.id === docId) {
      setSelectedDoc((prev: any) => ({ ...prev, status: newStatus }));
    }

    setIsUpdatingStatus(true);
    try {
      const response = await fetch(APPS_SCRIPT_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action: 'updateStatus', id: docId, status: newStatus })
      });
      const result = await response.json();
      if (result.status === 'success') {
        showToast(`Status diubah menjadi "${newStatus}" & tersimpan di Google Drive.`);
      } else {
        showToast('Status berubah di tampilan, namun gagal menyinkronkan ke server.', 'error');
      }
    } catch (err) {
      console.error('Update status error:', err);
      showToast('Status berubah secara lokal. Periksa koneksi untuk sinkronisasi.', 'info');
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  // Download & Copy Drive Link
  const handleDownload = (docItem: any) => {
    if (docItem.driveFileId) {
      const downloadUrl = `https://drive.google.com/uc?export=download&id=${docItem.driveFileId}`;
      window.open(downloadUrl, '_blank', 'noopener,noreferrer');
      showToast(`Mengunduh berkas dari Google Drive: ${docItem.fileName}`);
    } else if (docItem.fileUrl) {
      window.open(docItem.fileUrl, '_blank', 'noopener,noreferrer');
    }
  };

  const handleCopyDriveLink = async (url: string) => {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      showToast('Link Google Drive berhasil disalin!');
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      showToast('Gagal menyalin link.', 'error');
    }
  };

  // Export Rekap CSV
  const handleExportCSV = () => {
    if (filteredDocuments.length === 0) {
      showToast('Tidak ada data dokumen untuk diekspor.', 'info');
      return;
    }
    const headers = [
      'Judul Dokumen',
      'Nama File',
      'Kategori',
      'No. Referensi',
      'Vendor',
      'Nominal (IDR)',
      'Tanggal Dokumen',
      'Status',
      'Pengunggah',
      'Link Google Drive'
    ];
    const rows = filteredDocuments.map(d => [
      `"${(d.title || '').replace(/"/g, '""')}"`,
      `"${(d.fileName || '').replace(/"/g, '""')}"`,
      `"${(d.category || '').replace(/"/g, '""')}"`,
      `"${(d.refNumber || '').replace(/"/g, '""')}"`,
      `"${(d.vendor || '').replace(/"/g, '""')}"`,
      d.amount || 0,
      `"${d.docDate || ''}"`,
      `"${d.status || ''}"`,
      `"${(d.uploaderName || '').replace(/"/g, '""')}"`,
      `"${d.fileUrl || ''}"`
    ]);

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Rekap_Dokumen_Procurement_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('Rekap dokumen berhasil diunduh (CSV).');
  };

  // Filtered and Sorted Documents
  const filteredDocuments = useMemo(() => {
    return documents
      .filter(d => {
        const q = searchQuery.toLowerCase();
        const matchesSearch =
          !q ||
          d.title?.toLowerCase().includes(q) ||
          d.refNumber?.toLowerCase().includes(q) ||
          d.vendor?.toLowerCase().includes(q) ||
          d.notes?.toLowerCase().includes(q) ||
          d.tags?.some((tag: string) => tag.toLowerCase().includes(q));
        const matchesCategory = selectedCategory === 'All' || d.category === selectedCategory;
        const matchesStatus = selectedStatus === 'All' || d.status === selectedStatus;
        return matchesSearch && matchesCategory && matchesStatus;
      })
      .sort((a, b) => {
        if (sortBy === 'date-desc') return new Date(b.docDate || 0).getTime() - new Date(a.docDate || 0).getTime();
        if (sortBy === 'date-asc') return new Date(a.docDate || 0).getTime() - new Date(b.docDate || 0).getTime();
        if (sortBy === 'name-asc') return (a.title || '').localeCompare(b.title || '');
        if (sortBy === 'name-desc') return (b.title || '').localeCompare(a.title || '');
        if (sortBy === 'amount-desc') return (b.amount || 0) - (a.amount || 0);
        if (sortBy === 'size-desc') return (b.fileSize || 0) - (a.fileSize || 0);
        return 0;
      });
  }, [documents, searchQuery, selectedCategory, selectedStatus, sortBy]);

  // General Dashboard Statistics
  const stats = useMemo(() => {
    const totalDocs = documents.length;
    const totalAmount = documents.reduce((acc, curr) => acc + (curr.amount || 0), 0);
    const pendingCount = documents.filter(d => d.status === 'Pending Review').length;
    const approvedCount = documents.filter(d => d.status === 'Approved').length;
    const vendorsCount = new Set(documents.map(d => d.vendor).filter(v => v && v !== '-')).size;
    return { totalDocs, totalAmount, pendingCount, approvedCount, vendorsCount };
  }, [documents]);

  // Formatters
  const formatIDR = (val: number) => {
    if (!val) return 'Rp 0';
    return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(val);
  };

  const formatFileSize = (bytes: number) => {
    if (!bytes) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  const getFileTypeBadge = (type: string) => {
    const t = (type || '').toLowerCase();
    if (t.includes('pdf')) return { color: 'bg-rose-50 text-rose-600 border-rose-200', label: 'PDF', icon: FileText };
    if (t.includes('xls') || t.includes('sheet') || t.includes('csv'))
      return { color: 'bg-emerald-50 text-emerald-600 border-emerald-200', label: 'XLSX', icon: FileSpreadsheet };
    if (t.includes('doc')) return { color: 'bg-blue-50 text-blue-600 border-blue-200', label: 'DOCX', icon: FileText };
    if (t.includes('jpg') || t.includes('png') || t.includes('jpeg'))
      return { color: 'bg-purple-50 text-purple-600 border-purple-200', label: 'IMG', icon: FileImage };
    if (t.includes('zip') || t.includes('rar'))
      return { color: 'bg-amber-50 text-amber-600 border-amber-200', label: 'ZIP', icon: FileArchive };
    return { color: 'bg-slate-100 text-slate-600 border-slate-200', label: 'FILE', icon: Folder };
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'Approved':
        return (
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-sm font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
            <CheckCircle2 size={16} /> Approved
          </span>
        );
      case 'Pending Review':
        return (
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-sm font-semibold bg-amber-50 text-amber-700 border border-amber-200 whitespace-nowrap">
            <Clock size={16} /> Pending Review
          </span>
        );
      case 'Draft':
        return (
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-sm font-semibold bg-slate-100 text-slate-700 border border-slate-300 whitespace-nowrap">
            <FileCode size={16} /> Draft
          </span>
        );
      case 'Archived':
        return (
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-sm font-semibold bg-gray-100 text-gray-600 border border-gray-300 whitespace-nowrap">
            <Archive size={16} /> Archived
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-sm font-semibold bg-slate-100 text-slate-700 whitespace-nowrap">
            {status}
          </span>
        );
    }
  };

  // =========================================================================
  // HALAMAN LOGIN PENUH (WAJIB LOGIN SEBELUM MELIHAT DAFTAR DOKUMEN)
  // =========================================================================
  if (!user || user.isAnonymous) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-indigo-50/40 to-slate-100 text-slate-800 font-sans flex flex-col justify-between p-4 sm:p-6 antialiased selection:bg-indigo-600 selection:text-white">
        {/* Toast Notification */}
        {toastMessage && (
          <div
            className={`fixed bottom-6 right-6 z-50 flex items-center gap-3 px-5 py-4 rounded-2xl shadow-xl border text-base font-semibold transition-all ${
              toastMessage.type === 'error'
                ? 'bg-rose-600 border-rose-700 text-white'
                : toastMessage.type === 'info'
                ? 'bg-slate-800 border-slate-700 text-white'
                : 'bg-emerald-600 border-emerald-700 text-white'
            }`}
          >
            {toastMessage.type === 'error' ? (
              <AlertCircle size={22} className="shrink-0" />
            ) : (
              <CheckCircle2 size={22} className="shrink-0" />
            )}
            <span>{toastMessage.msg}</span>
            <button onClick={() => setToastMessage(null)} className="ml-2 hover:opacity-75">
              <X size={18} />
            </button>
          </div>
        )}

        {/* Top Minimal Brand Bar */}
        <div className="max-w-6xl w-full mx-auto flex items-center justify-between pt-2">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-indigo-600 to-blue-500 flex items-center justify-center shadow-md shadow-indigo-500/20 text-white">
              <ShieldCheck size={26} />
            </div>
            <div>
              <span className="font-extrabold text-xl text-slate-900 tracking-tight block leading-none">
                ProcureDoc
              </span>
              <span className="text-xs font-medium text-slate-500">Divisi Procurement</span>
            </div>
          </div>

          <div className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 bg-white border border-slate-200 px-3.5 py-2 rounded-full shadow-sm">
            <Lock size={14} className="text-indigo-600" />
            <span>Akses Terbatas • Internal Portal</span>
          </div>
        </div>

        {/* Center Login Card */}
        <div className="w-full max-w-lg mx-auto my-auto py-8">
          <div className="bg-white border border-slate-200/90 rounded-3xl shadow-xl shadow-slate-200/60 overflow-hidden">
            {/* Header Card */}
            <div className="px-8 pt-8 pb-6 bg-slate-50/70 border-b border-slate-100 text-center">
              <div className="w-16 h-16 rounded-2xl bg-indigo-50 text-indigo-600 border border-indigo-100 flex items-center justify-center mx-auto mb-4 shadow-sm">
                <ShieldCheck size={34} />
              </div>
              <h1 className="font-extrabold text-2xl sm:text-3xl text-slate-900 tracking-tight">
                {authMode === 'login' ? 'Masuk ke Portal Procurement' : 'Buat Akun Officer Baru'}
              </h1>
              <p className="text-base text-slate-500 mt-2">
                {authMode === 'login'
                  ? 'Silakan masuk menggunakan akun Anda untuk melihat dan mengelola arsip dokumen.'
                  : 'Lengkapi data di bawah ini untuk mendapatkan akses penuh ke portal arsip.'}
              </p>

              {/* Mode Switch Tabs */}
              <div className="grid grid-cols-2 gap-1.5 bg-slate-200/70 p-1.5 rounded-2xl mt-6">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('login');
                    setAuthError('');
                  }}
                  className={`flex items-center justify-center gap-2 py-2.5 rounded-xl text-base font-bold transition-all ${
                    authMode === 'login'
                      ? 'bg-white text-indigo-600 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <LogIn size={18} /> Masuk Akun
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('signup');
                    setAuthError('');
                  }}
                  className={`flex items-center justify-center gap-2 py-2.5 rounded-xl text-base font-bold transition-all ${
                    authMode === 'signup'
                      ? 'bg-white text-indigo-600 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <UserPlus size={18} /> Daftar Akun
                </button>
              </div>
            </div>

            {/* Form */}
            <form onSubmit={handleAuthSubmit} className="p-8 space-y-5">
              {authError && (
                <div className="bg-rose-50 border border-rose-200 text-rose-700 text-base p-4 rounded-2xl flex items-center gap-2.5">
                  <AlertCircle size={20} className="shrink-0 text-rose-600" />
                  <span>{authError}</span>
                </div>
              )}

              {authMode === 'signup' && (
                <div>
                  <label className="block text-base font-semibold text-slate-700 mb-2">Nama Lengkap *</label>
                  <div className="relative">
                    <User size={19} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      required
                      placeholder="Contoh: Ahmad Subagja"
                      value={authForm.name}
                      onChange={e => setAuthForm({ ...authForm, name: e.target.value })}
                      className="w-full bg-slate-50 focus:bg-white border border-slate-300 rounded-xl pl-12 pr-4 py-3.5 text-base text-slate-900 placeholder-slate-400 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 transition-all"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-base font-semibold text-slate-700 mb-2">Email Perusahaan *</label>
                <div className="relative">
                  <Mail size={19} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="email"
                    required
                    placeholder="nama@perusahaan.co.id"
                    value={authForm.email}
                    onChange={e => setAuthForm({ ...authForm, email: e.target.value })}
                    className="w-full bg-slate-50 focus:bg-white border border-slate-300 rounded-xl pl-12 pr-4 py-3.5 text-base text-slate-900 placeholder-slate-400 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 transition-all"
                  />
                </div>
              </div>

              <div>
                <label className="block text-base font-semibold text-slate-700 mb-2">Kata Sandi *</label>
                <div className="relative">
                  <KeyRound size={19} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="password"
                    required
                    placeholder="Masukkan kata sandi Anda"
                    value={authForm.password}
                    onChange={e => setAuthForm({ ...authForm, password: e.target.value })}
                    className="w-full bg-slate-50 focus:bg-white border border-slate-300 rounded-xl pl-12 pr-4 py-3.5 text-base text-slate-900 placeholder-slate-400 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 transition-all"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-4 rounded-2xl text-base font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-lg shadow-indigo-600/25 transition-all hover:scale-[1.01] active:scale-[0.99] flex items-center justify-center gap-2 mt-2"
              >
                {authMode === 'login' ? (
                  <>
                    <LogIn size={20} /> Masuk ke Dashboard
                  </>
                ) : (
                  <>
                    <UserPlus size={20} /> Daftarkan Akun & Masuk
                  </>
                )}
              </button>
            </form>
          </div>
        </div>

        {/* Bottom Copyright */}
        <footer className="text-center text-sm text-slate-500 pb-2">
          © 2026 ProcureDoc — Sistem Manajemen Dokumen & Arsip Pengadaan
        </footer>
      </div>
    );
  }

  // =========================================================================
  // HALAMAN UTAMA PORTAL (TAMPIL SETELAH BERHASIL LOGIN)
  // =========================================================================
  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 font-sans flex flex-col antialiased selection:bg-indigo-600 selection:text-white text-base">
      {/* Toast Notification */}
      {toastMessage && (
        <div
          className={`fixed bottom-6 right-6 z-50 flex items-center gap-3 px-5 py-4 rounded-2xl shadow-xl border text-base font-semibold transition-all ${
            toastMessage.type === 'error'
              ? 'bg-rose-600 border-rose-700 text-white'
              : toastMessage.type === 'info'
              ? 'bg-slate-800 border-slate-700 text-white'
              : 'bg-emerald-600 border-emerald-700 text-white'
          }`}
        >
          {toastMessage.type === 'error' ? (
            <AlertCircle size={22} className="shrink-0" />
          ) : (
            <CheckCircle2 size={22} className="shrink-0" />
          )}
          <span>{toastMessage.msg}</span>
          <button onClick={() => setToastMessage(null)} className="ml-2 hover:opacity-75">
            <X size={18} />
          </button>
        </div>
      )}

      {/* TOP HEADER */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200 shadow-sm px-4 lg:px-8 py-4">
        <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-4">
          {/* Logo & Portal Name */}
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-indigo-600 to-blue-500 flex items-center justify-center shadow-md shadow-indigo-500/20 text-white font-bold shrink-0">
              <ShieldCheck size={28} />
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="font-extrabold text-2xl leading-tight tracking-tight text-slate-900">ProcureDoc</h1>
                <span className="text-xs font-bold uppercase tracking-wider bg-emerald-50 text-emerald-700 px-2.5 py-1 rounded-md border border-emerald-200">
                  Google Drive Sync
                </span>
              </div>
              <p className="text-sm text-slate-500 mt-0.5">Sistem Manajemen Dokumen & Arsip Pengadaan</p>
            </div>
          </div>

          {/* Quick Search Header Bar */}
          <div className="hidden md:flex items-center flex-1 max-w-lg mx-6">
            <div className="relative w-full">
              <Search size={19} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Cari file, PO, vendor, atau tag..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="w-full bg-slate-100/80 border border-slate-200 rounded-xl pl-12 pr-4 py-3 text-base text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 transition-all"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X size={18} />
                </button>
              )}
            </div>
          </div>

          {/* User & Actions */}
          <div className="flex items-center gap-3">
            <button
              onClick={() => fetchDocumentsFromDrive(true)}
              disabled={isLoadingDocs}
              title="Sinkronkan ulang dari Google Drive"
              className="p-3 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-600 hover:text-slate-900 transition-all disabled:opacity-50"
            >
              <RefreshCw size={20} className={isLoadingDocs ? 'animate-spin text-indigo-600' : ''} />
            </button>

            <div className="flex items-center gap-3">
              <div className="hidden sm:flex flex-col text-right">
                <span className="text-base font-bold text-slate-800">
                  {user.displayName || user.email?.split('@')[0]}
                </span>
                <span className="text-xs text-emerald-600 font-semibold flex items-center justify-end gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span> Procurement Officer
                </span>
              </div>
              <div className="w-11 h-11 rounded-full bg-indigo-100 border border-indigo-200 flex items-center justify-center text-indigo-700 font-bold text-lg">
                {(user.displayName || user.email || 'U')[0].toUpperCase()}
              </div>
              <button
                onClick={handleLogout}
                title="Keluar / Logout"
                className="p-2.5 rounded-xl text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-all"
              >
                <LogOut size={21} />
              </button>
            </div>

            <button
              onClick={() => setUploadModalOpen(true)}
              className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-3 rounded-xl text-base font-bold transition-all shadow-md shadow-emerald-600/20 hover:scale-[1.02] active:scale-[0.98] whitespace-nowrap"
            >
              <Plus size={20} /> Unggah File
            </button>
          </div>
        </div>
      </header>

      {/* MAIN CONTENT AREA */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 lg:px-8 py-8 space-y-6">
        {/* STATS OVERVIEW CARDS */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
          <div className="bg-white border border-slate-200/90 rounded-2xl p-6 flex items-center justify-between shadow-sm hover:shadow-md transition-shadow">
            <div>
              <p className="text-base font-medium text-slate-500">Total Dokumentasi</p>
              <h3 className="text-3xl font-extrabold text-slate-900 mt-1.5">
                {stats.totalDocs} <span className="text-base font-medium text-slate-500">File</span>
              </h3>
              <p className="text-sm font-medium text-emerald-600 mt-1.5 flex items-center gap-1.5">
                <CheckCircle2 size={16} /> {stats.approvedCount} Disetujui
              </p>
            </div>
            <div className="w-14 h-14 rounded-2xl bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center shrink-0">
              <Folder size={28} />
            </div>
          </div>

          <div className="bg-white border border-slate-200/90 rounded-2xl p-6 flex items-center justify-between gap-3 shadow-sm hover:shadow-md transition-shadow">
            <div className="min-w-0">
              <p className="text-base font-medium text-slate-500">Est. Total Nilai PO / Kontrak</p>
              <h3
                className="text-xl lg:text-2xl font-extrabold text-emerald-600 mt-1.5 break-words leading-snug"
                title={formatIDR(stats.totalAmount)}
              >
                {formatIDR(stats.totalAmount)}
              </h3>
              <p className="text-sm text-slate-500 mt-1.5">Akumulasi dokumen terdaftar</p>
            </div>
            <div className="w-14 h-14 rounded-2xl bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
              <DollarSign size={28} />
            </div>
          </div>

          <div className="bg-white border border-slate-200/90 rounded-2xl p-6 flex items-center justify-between shadow-sm hover:shadow-md transition-shadow">
            <div>
              <p className="text-base font-medium text-slate-500">Pending Review</p>
              <h3 className="text-3xl font-extrabold text-amber-500 mt-1.5">
                {stats.pendingCount} <span className="text-base font-medium text-slate-500">Berkas</span>
              </h3>
              <p className="text-sm text-amber-600 font-medium mt-1.5">Membutuhkan verifikasi tim</p>
            </div>
            <div className="w-14 h-14 rounded-2xl bg-amber-50 border border-amber-100 text-amber-500 flex items-center justify-center shrink-0">
              <Clock size={28} />
            </div>
          </div>

          <div className="bg-white border border-slate-200/90 rounded-2xl p-6 flex items-center justify-between shadow-sm hover:shadow-md transition-shadow">
            <div>
              <p className="text-base font-medium text-slate-500">Vendor Terkait</p>
              <h3 className="text-3xl font-extrabold text-purple-600 mt-1.5">
                {stats.vendorsCount} <span className="text-base font-medium text-slate-500">Entitas</span>
              </h3>
              <p className="text-sm text-slate-500 mt-1.5">Rekanan aktif tercatat</p>
            </div>
            <div className="w-14 h-14 rounded-2xl bg-purple-50 border border-purple-100 text-purple-600 flex items-center justify-center shrink-0">
              <Building2 size={28} />
            </div>
          </div>
        </div>

        {/* SEARCH, FILTER & VIEW CONTROLS */}
        <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-sm flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3 flex-1">
            {/* Mobile Search */}
            <div className="w-full md:hidden mb-1">
              <div className="relative">
                <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Cari file, PO, vendor..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-10 pr-4 py-2.5 text-base text-slate-800"
                />
              </div>
            </div>

            {/* Category Dropdown */}
            <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 px-4 py-2.5 rounded-xl text-base text-slate-700">
              <Filter size={17} className="text-indigo-600 shrink-0" />
              <span className="text-slate-500">Kategori:</span>
              <select
                value={selectedCategory}
                onChange={e => setSelectedCategory(e.target.value)}
                className="bg-transparent text-slate-900 font-semibold focus:outline-none cursor-pointer"
              >
                <option value="All">Semua Kategori</option>
                {CATEGORIES.map(cat => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            {/* Status Dropdown */}
            <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 px-4 py-2.5 rounded-xl text-base text-slate-700">
              <span className="text-slate-500">Status:</span>
              <select
                value={selectedStatus}
                onChange={e => setSelectedStatus(e.target.value)}
                className="bg-transparent text-slate-900 font-semibold focus:outline-none cursor-pointer"
              >
                <option value="All">Semua Status</option>
                {STATUS_LIST.map(st => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            {/* Sorting Dropdown */}
            <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 px-4 py-2.5 rounded-xl text-base text-slate-700">
              <ArrowUpDown size={17} className="text-slate-500 shrink-0" />
              <select
                value={sortBy}
                onChange={e => setSortBy(e.target.value)}
                className="bg-transparent text-slate-800 font-medium focus:outline-none cursor-pointer"
              >
                <option value="date-desc">Tanggal Terbaru</option>
                <option value="date-asc">Tanggal Terlama</option>
                <option value="name-asc">Nama A-Z</option>
                <option value="name-desc">Nama Z-A</option>
                <option value="amount-desc">Nominal Tertinggi</option>
                <option value="size-desc">Ukuran Terbesar</option>
              </select>
            </div>
          </div>

          {/* Right Controls: Export CSV + View Toggle */}
          <div className="flex items-center gap-3 self-end lg:self-auto">
            <button
              onClick={handleExportCSV}
              title="Unduh rekap data ke Excel / CSV"
              className="flex items-center gap-2 bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 px-4 py-2.5 rounded-xl text-base font-semibold transition-all whitespace-nowrap"
            >
              <FileDown size={18} className="text-emerald-600" /> Export Rekap
            </button>

            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200">
              <button
                onClick={() => setViewMode('table')}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-base font-semibold transition-all whitespace-nowrap ${
                  viewMode === 'table' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <List size={18} /> Tabel
              </button>
              <button
                onClick={() => setViewMode('grid')}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-base font-semibold transition-all whitespace-nowrap ${
                  viewMode === 'grid' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Grid size={18} /> Kartu Grid
              </button>
            </div>
          </div>
        </div>

        {/* RESULTS SUMMARY BAR */}
        <div className="flex items-center justify-between text-base text-slate-600 px-1">
          <span>
            {isLoadingDocs && documents.length === 0 ? (
              'Menyinkronkan arsip dengan Google Drive...'
            ) : (
              <>
                Menampilkan <strong className="text-slate-900">{filteredDocuments.length}</strong> dari {documents.length}{' '}
                dokumen {lastSyncedAt && <span className="text-slate-400">• Sinkron terakhir {lastSyncedAt}</span>}
              </>
            )}
          </span>
          {(searchQuery || selectedCategory !== 'All' || selectedStatus !== 'All') && (
            <button
              onClick={() => {
                setSearchQuery('');
                setSelectedCategory('All');
                setSelectedStatus('All');
              }}
              className="text-indigo-600 font-semibold hover:underline flex items-center gap-1"
            >
              <X size={16} /> Reset Filter
            </button>
          )}
        </div>

        {/* DOCUMENT LIST CONTAINER */}
        {isLoadingDocs && documents.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-16 text-center flex flex-col items-center justify-center shadow-sm">
            <RefreshCw size={38} className="text-indigo-600 animate-spin mb-4" />
            <h4 className="text-lg font-bold text-slate-800">Memuat Dokumen dari Google Drive...</h4>
            <p className="text-base text-slate-500 mt-1">Mohon tunggu sebentar</p>
          </div>
        ) : filteredDocuments.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-16 text-center flex flex-col items-center justify-center shadow-sm">
            <div className="rounded-2xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400 mb-4 p-4">
              <Folder size={38} />
            </div>
            <h4 className="text-xl font-bold text-slate-800">
              {documents.length === 0 ? 'Belum Ada Dokumen Tersimpan' : 'Tidak Ada Dokumen Ditemukan'}
            </h4>
            <p className="text-base text-slate-500 max-w-md mt-1.5">
              {documents.length === 0
                ? 'Klik tombol "+ Unggah File" di pojok kanan atas untuk mulai mengarsipkan dokumen ke Google Drive.'
                : 'Coba sesuaikan kata kunci pencarian atau ganti filter kategori/status Anda.'}
            </p>
            {documents.length > 0 && (
              <button
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('All');
                  setSelectedStatus('All');
                }}
                className="mt-5 px-5 py-2.5 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-base font-semibold transition-all"
              >
                Bersihkan Filter
              </button>
            )}
          </div>
        ) : viewMode === 'table' ? (
          /* TABLE VIEW */
          <div className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-base border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 text-xs font-bold uppercase tracking-wider">
                    <th className="py-4 px-5 min-w-[290px]">Nama Dokumen & File</th>
                    <th className="py-4 px-5 whitespace-nowrap">Kategori</th>
                    <th className="py-4 px-5 min-w-[230px] whitespace-nowrap">No. Ref / Vendor</th>
                    <th className="py-4 px-5 whitespace-nowrap">Nilai (IDR)</th>
                    <th className="py-4 px-5 whitespace-nowrap">Tanggal</th>
                    <th className="py-4 px-5 whitespace-nowrap">Status</th>
                    <th className="py-4 px-5 text-right whitespace-nowrap">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {filteredDocuments.map(docItem => {
                    const typeBadge = getFileTypeBadge(docItem.fileType);
                    const TypeIcon = typeBadge.icon;
                    return (
                      <tr
                        key={docItem.id}
                        className="hover:bg-indigo-50/40 transition-colors group cursor-pointer"
                        onClick={() => {
                          setSelectedDoc(docItem);
                          setCopiedLink(false);
                          setDetailModalOpen(true);
                        }}
                      >
                        <td className="py-4 px-5">
                          <div className="flex items-center gap-3.5">
                            <div
                              className={`w-12 h-12 rounded-xl border flex items-center justify-center shrink-0 ${typeBadge.color}`}
                            >
                              <TypeIcon size={24} />
                            </div>
                            <div className="min-w-0 max-w-sm lg:max-w-md">
                              <h4 className="font-bold text-slate-900 truncate group-hover:text-indigo-600 transition-colors text-base">
                                {docItem.title}
                              </h4>
                              <div className="flex items-center gap-2 text-sm text-slate-500 mt-0.5 whitespace-nowrap">
                                <span className="truncate max-w-[230px]">{docItem.fileName}</span>
                                <span>•</span>
                                <span className="shrink-0">{formatFileSize(docItem.fileSize)}</span>
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-4 px-5 whitespace-nowrap">
                          <span className="inline-block px-3 py-1.5 rounded-lg text-sm font-semibold bg-slate-100 text-slate-700 border border-slate-200 whitespace-nowrap">
                            {docItem.category}
                          </span>
                        </td>
                        <td className="py-4 px-5 min-w-[230px]">
                          <div className="font-bold text-slate-800 text-base">{docItem.vendor}</div>
                          <div className="text-sm font-mono text-slate-500 mt-0.5">{docItem.refNumber}</div>
                        </td>
                        <td className="py-4 px-5 font-bold text-slate-900 whitespace-nowrap text-base">
                          {docItem.amount ? formatIDR(docItem.amount) : '-'}
                        </td>
                        <td className="py-4 px-5 whitespace-nowrap text-slate-600 text-base">
                          {docItem.docDate || 'N/A'}
                        </td>
                        <td className="py-4 px-5 whitespace-nowrap">{getStatusBadge(docItem.status)}</td>
                        <td className="py-4 px-5 text-right whitespace-nowrap" onClick={e => e.stopPropagation()}>
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => {
                                setSelectedDoc(docItem);
                                setCopiedLink(false);
                                setDetailModalOpen(true);
                              }}
                              title="Lihat Detail"
                              className="p-2.5 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-xl transition-all"
                            >
                              <Eye size={19} />
                            </button>
                            <button
                              onClick={() => handleDownload(docItem)}
                              title="Unduh File"
                              className="p-2.5 text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 rounded-xl transition-all"
                            >
                              <Download size={19} />
                            </button>
                            <button
                              onClick={() => handleDeleteDocument(docItem.id)}
                              title="Hapus Dokumen"
                              className="p-2.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-all"
                            >
                              <Trash2 size={19} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          /* GRID / CARD VIEW */
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredDocuments.map(docItem => {
              const typeBadge = getFileTypeBadge(docItem.fileType);
              const TypeIcon = typeBadge.icon;
              return (
                <div
                  key={docItem.id}
                  onClick={() => {
                    setSelectedDoc(docItem);
                    setCopiedLink(false);
                    setDetailModalOpen(true);
                  }}
                  className="bg-white hover:bg-slate-50/70 border border-slate-200 hover:border-indigo-300 rounded-2xl p-6 flex flex-col justify-between transition-all duration-200 group cursor-pointer shadow-sm hover:shadow-md"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-4">
                      <div className={`w-12 h-12 rounded-xl border flex items-center justify-center ${typeBadge.color}`}>
                        <TypeIcon size={24} />
                      </div>
                      <div>{getStatusBadge(docItem.status)}</div>
                    </div>
                    <h4 className="font-bold text-lg text-slate-900 group-hover:text-indigo-600 transition-colors line-clamp-2 leading-snug">
                      {docItem.title}
                    </h4>
                    <div className="mt-3 space-y-2 text-base">
                      <div className="flex items-center gap-2 text-slate-700 font-medium">
                        <Building2 size={16} className="text-slate-400 shrink-0" />
                        <span className="truncate">{docItem.vendor}</span>
                      </div>
                      <div className="flex items-center gap-2 text-slate-600">
                        <Tag size={16} className="text-slate-400 shrink-0" />
                        <span>{docItem.category}</span>
                      </div>
                    </div>
                    {docItem.tags && docItem.tags.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mt-4">
                        {docItem.tags.slice(0, 3).map((tg: string, idx: number) => (
                          <span
                            key={idx}
                            className="text-xs font-medium bg-slate-100 text-slate-600 px-2.5 py-1 rounded-md border border-slate-200"
                          >
                            #{tg}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between text-base">
                    <div>
                      <div className="text-sm text-slate-500 font-mono">{docItem.refNumber}</div>
                      <div className="font-bold text-slate-900 mt-0.5">
                        {docItem.amount ? formatIDR(docItem.amount) : formatFileSize(docItem.fileSize)}
                      </div>
                    </div>
                    <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
                      <button
                        onClick={() => handleDownload(docItem)}
                        className="p-2.5 text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 rounded-xl transition-all"
                        title="Unduh File"
                      >
                        <Download size={20} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* FOOTER */}
      <footer className="mt-auto border-t border-slate-200 bg-white py-5 px-4 text-center text-base text-slate-500">
        <div className="max-w-[1440px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <p>© 2026 ProcureDoc — Sistem Manajemen Dokumen & Arsip Pengadaan</p>
          <div className="flex items-center gap-2 text-emerald-600 font-semibold">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
            <span>Terhubung ke Google Drive</span>
          </div>
        </div>
      </footer>

      {/* --- UPLOAD FILE MODAL --- */}
      {uploadModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl flex flex-col">
            <div className="flex items-center justify-between px-6 py-5 border-b border-slate-100">
              <div className="flex items-center gap-3.5">
                <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-200 flex items-center justify-center">
                  <Upload size={22} />
                </div>
                <div>
                  <h3 className="font-bold text-xl text-slate-900">Unggah Dokumen ke Google Drive</h3>
                  <p className="text-sm text-slate-500">Berkas akan otomatis disimpan ke folder arsip Google Drive</p>
                </div>
              </div>
              <button
                onClick={() => setUploadModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 p-1.5 rounded-xl hover:bg-slate-100"
              >
                <X size={22} />
              </button>
            </div>

            <form onSubmit={handleUploadSubmit} className="p-6 space-y-5">
              {/* Drag and Drop Zone */}
              <div
                onDragOver={e => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={handleDrop}
                className={`border-2 border-dashed rounded-2xl p-7 text-center cursor-pointer transition-all ${
                  dragOver
                    ? 'border-indigo-500 bg-indigo-50'
                    : 'border-slate-300 bg-slate-50/70 hover:border-indigo-400 hover:bg-slate-50'
                }`}
              >
                <input type="file" id="file-upload" onChange={handleFileSelect} className="hidden" />
                <label htmlFor="file-upload" className="cursor-pointer flex flex-col items-center">
                  <div className="w-14 h-14 rounded-full bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 mb-3">
                    <Upload size={26} />
                  </div>
                  {uploadForm.file ? (
                    <div>
                      <p className="text-base font-bold text-emerald-600">{uploadForm.file.name}</p>
                      <p className="text-sm text-slate-500 mt-0.5">{formatFileSize(uploadForm.file.size)}</p>
                    </div>
                  ) : (
                    <div>
                      <p className="text-base font-semibold text-slate-800">
                        Tarik berkas ke sini atau{' '}
                        <span className="text-indigo-600 underline font-bold">Pilih Berkas</span>
                      </p>
                      <p className="text-sm text-slate-500 mt-1">Mendukung PDF, XLSX, DOCX, PNG, JPG, ZIP (Maks 25MB)</p>
                    </div>
                  )}
                </label>
              </div>

              {/* Upload Progress Bar */}
              {isUploading && (
                <div className="space-y-1.5">
                  <div className="flex justify-between text-sm font-medium text-slate-600">
                    <span>Mengirim berkas ke Google Drive...</span>
                    <span>{uploadProgress}%</span>
                  </div>
                  <div className="w-full bg-slate-200 h-2.5 rounded-full overflow-hidden">
                    <div
                      className="bg-emerald-500 h-full transition-all duration-300"
                      style={{ width: `${uploadProgress}%` }}
                    ></div>
                  </div>
                </div>
              )}

              {/* Form Grid Fields */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-base font-semibold text-slate-700 mb-1.5">Judul Dokumen *</label>
                  <input
                    type="text"
                    required
                    placeholder="Contoh: Kontrak Perjanjian Pengadaan Server 2026"
                    value={uploadForm.title}
                    onChange={e => setUploadForm({ ...uploadForm, title: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded-xl px-4 py-3 text-base text-slate-900 placeholder-slate-400 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>

                <div>
                  <label className="block text-base font-semibold text-slate-700 mb-1.5">Kategori Dokumen *</label>
                  <select
                    value={uploadForm.category}
                    onChange={e => setUploadForm({ ...uploadForm, category: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded-xl px-4 py-3 text-base text-slate-900 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                  >
                    {CATEGORIES.map(c => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-base font-semibold text-slate-700 mb-1.5">Nomor Referensi / PO *</label>
                  <input
                    type="text"
                    required
                    placeholder="Contoh: PO-2026-9901 atau KTR-004"
                    value={uploadForm.refNumber}
                    onChange={e => setUploadForm({ ...uploadForm, refNumber: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded-xl px-4 py-3 text-base text-slate-900 placeholder-slate-400 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>

                <div>
                  <label className="block text-base font-semibold text-slate-700 mb-1.5">Nama Vendor / Rekanan *</label>
                  <input
                    type="text"
                    required
                    placeholder="Contoh: PT Solusi Teknologi Nusantara"
                    value={uploadForm.vendor}
                    onChange={e => setUploadForm({ ...uploadForm, vendor: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded-xl px-4 py-3 text-base text-slate-900 placeholder-slate-400 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>

                <div>
                  <label className="block text-base font-semibold text-slate-700 mb-1.5">Nominal Kontrak / PO (IDR)</label>
                  <input
                    type="number"
                    min="0"
                    placeholder="Contoh: 150000000"
                    value={uploadForm.amount}
                    onChange={e => setUploadForm({ ...uploadForm, amount: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded-xl px-4 py-3 text-base text-slate-900 placeholder-slate-400 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                  />
                  {uploadForm.amount && Number(uploadForm.amount) > 0 && (
                    <p className="text-sm text-emerald-600 mt-1 font-semibold">
                      Terbaca: {formatIDR(Number(uploadForm.amount))}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-base font-semibold text-slate-700 mb-1.5">Tanggal Dokumen</label>
                  <input
                    type="date"
                    value={uploadForm.docDate}
                    onChange={e => setUploadForm({ ...uploadForm, docDate: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded-xl px-4 py-3 text-base text-slate-900 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>

                <div>
                  <label className="block text-base font-semibold text-slate-700 mb-1.5">Status Dokumen</label>
                  <select
                    value={uploadForm.status}
                    onChange={e => setUploadForm({ ...uploadForm, status: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded-xl px-4 py-3 text-base text-slate-900 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                  >
                    {STATUS_LIST.map(st => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-2">
                  <label className="block text-base font-semibold text-slate-700 mb-1.5">Tag (Pisahkan dengan koma)</label>
                  <input
                    type="text"
                    placeholder="Hardware, Server, High Value, Q1 2026"
                    value={uploadForm.tagsInput}
                    onChange={e => setUploadForm({ ...uploadForm, tagsInput: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded-xl px-4 py-3 text-base text-slate-900 placeholder-slate-400 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-base font-semibold text-slate-700 mb-1.5">Catatan / Deskripsi Singkat</label>
                  <textarea
                    rows={3}
                    placeholder="Tambahkan penjelasan, ruang lingkup, atau instruksi penanganan..."
                    value={uploadForm.notes}
                    onChange={e => setUploadForm({ ...uploadForm, notes: e.target.value })}
                    className="w-full bg-white border border-slate-300 rounded-xl px-4 py-3 text-base text-slate-900 placeholder-slate-400 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setUploadModalOpen(false)}
                  className="px-5 py-3 rounded-xl text-base font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isUploading}
                  className="px-6 py-3 rounded-xl text-base font-bold bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white shadow-md shadow-emerald-600/20 transition-all"
                >
                  {isUploading ? 'Mengunggah ke Drive...' : 'Simpan & Unggah'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* --- DETAIL / PREVIEW MODAL --- */}
      {detailModalOpen && selectedDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl flex flex-col">
            <div className="flex items-center justify-between px-6 py-5 border-b border-slate-100 bg-slate-50/70">
              <div className="flex items-center gap-3.5">
                <div
                  className={`w-12 h-12 rounded-xl border flex items-center justify-center shrink-0 ${
                    getFileTypeBadge(selectedDoc.fileType).color
                  }`}
                >
                  <FileText size={24} />
                </div>
                <div>
                  <h3 className="font-bold text-xl text-slate-900">{selectedDoc.title}</h3>
                  <p className="text-sm text-slate-500">
                    {selectedDoc.fileName} • {formatFileSize(selectedDoc.fileSize)}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setDetailModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 p-1.5 rounded-xl hover:bg-slate-200/70"
              >
                <X size={22} />
              </button>
            </div>

            <div className="p-6 space-y-6">
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <span className="text-sm font-medium text-slate-500 block mb-1.5">Status Dokumen</span>
                  {getStatusBadge(selectedDoc.status)}
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="text-base text-slate-600 font-medium">
                    {isUpdatingStatus ? 'Menyimpan...' : 'Ubah Status:'}
                  </span>
                  <select
                    value={selectedDoc.status}
                    disabled={isUpdatingStatus}
                    onChange={e => handleUpdateStatus(selectedDoc.id, e.target.value)}
                    className="bg-white border border-slate-300 text-base font-semibold text-slate-800 px-3.5 py-2 rounded-xl focus:outline-none focus:border-indigo-500 disabled:opacity-50"
                  >
                    {STATUS_LIST.map(st => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-base">
                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200/80">
                  <span className="text-sm text-slate-500 block mb-1">Nomor Referensi</span>
                  <span className="font-mono font-bold text-slate-900">{selectedDoc.refNumber}</span>
                </div>
                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200/80">
                  <span className="text-sm text-slate-500 block mb-1">Nama Vendor</span>
                  <span className="font-bold text-slate-900">{selectedDoc.vendor}</span>
                </div>
                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200/80">
                  <span className="text-sm text-slate-500 block mb-1">Kategori</span>
                  <span className="font-semibold text-indigo-600">{selectedDoc.category}</span>
                </div>
                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200/80">
                  <span className="text-sm text-slate-500 block mb-1">Nilai Kontrak / PO</span>
                  <span className="font-extrabold text-emerald-600">
                    {selectedDoc.amount ? formatIDR(selectedDoc.amount) : 'Tidak Tercantum'}
                  </span>
                </div>
                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200/80">
                  <span className="text-sm text-slate-500 block mb-1">Tanggal Dokumen</span>
                  <span className="font-semibold text-slate-800">{selectedDoc.docDate || '-'}</span>
                </div>
                <div className="bg-slate-50 p-4 rounded-xl border border-slate-200/80">
                  <span className="text-sm text-slate-500 block mb-1">Pengunggah</span>
                  <span className="font-semibold text-slate-800">{selectedDoc.uploaderName}</span>
                </div>
              </div>

              {selectedDoc.notes && (
                <div>
                  <h4 className="text-sm font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                    Catatan & Deskripsi
                  </h4>
                  <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 text-base text-slate-700 leading-relaxed">
                    {selectedDoc.notes}
                  </div>
                </div>
              )}

              {selectedDoc.tags && selectedDoc.tags.length > 0 && (
                <div>
                  <h4 className="text-sm font-bold text-slate-500 uppercase tracking-wider mb-1.5">Label / Tag</h4>
                  <div className="flex flex-wrap gap-2">
                    {selectedDoc.tags.map((tg: string, idx: number) => (
                      <span
                        key={idx}
                        className="text-sm font-medium bg-slate-100 text-slate-700 px-3 py-1 rounded-lg border border-slate-200"
                      >
                        #{tg}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Google Drive Actions */}
              <div className="bg-indigo-50/50 rounded-2xl border border-indigo-100 p-6 text-center flex flex-col items-center justify-center space-y-3">
                <div className="w-12 h-12 rounded-full bg-white border border-indigo-100 shadow-sm flex items-center justify-center text-indigo-600">
                  <FileText size={24} />
                </div>
                <div>
                  <h5 className="text-lg font-bold text-slate-900">Arsip Digital Google Drive</h5>
                  <p className="text-sm text-slate-500 mt-0.5">{selectedDoc.fileName}</p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                  {selectedDoc.fileUrl && (
                    <>
                      <a
                        href={selectedDoc.fileUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-2 bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 px-4 py-2.5 rounded-xl text-base font-bold transition-all shadow-sm"
                      >
                        <ExternalLink size={17} /> Buka di Drive
                      </a>
                      <button
                        onClick={() => handleCopyDriveLink(selectedDoc.fileUrl)}
                        className="flex items-center gap-2 bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 px-4 py-2.5 rounded-xl text-base font-bold transition-all shadow-sm"
                      >
                        {copiedLink ? <Check size={17} className="text-emerald-600" /> : <Copy size={17} />}
                        {copiedLink ? 'Link Tersalin' : 'Salin Link'}
                      </button>
                    </>
                  )}
                  <button
                    onClick={() => handleDownload(selectedDoc)}
                    className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2.5 rounded-xl text-base font-bold transition-all shadow-sm"
                  >
                    <Download size={17} /> Unduh Berkas
                  </button>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between px-6 py-4 border-t border-slate-100 bg-slate-50">
              <button
                onClick={() => handleDeleteDocument(selectedDoc.id)}
                className="flex items-center gap-1.5 text-rose-600 hover:text-rose-700 text-base font-semibold px-4 py-2 rounded-xl hover:bg-rose-50 transition-colors"
              >
                <Trash2 size={17} /> Hapus Dokumen
              </button>

              <button
                onClick={() => setDetailModalOpen(false)}
                className="px-5 py-2.5 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 text-base font-bold transition-all"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
