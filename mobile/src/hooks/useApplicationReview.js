import { useCallback, useState } from 'react';
import ReasonDialog from '../components/ReasonDialog';
import { useAuth } from '../context/AuthContext';
import { useDialog } from '../context/DialogContext';
import { useToast } from '../context/ToastContext';
import { adminApproveApplication, adminRejectApplication } from '../services/ApiService';
import { fetchAdminAgents } from '../services/agentStore';
import { APPLICATION_REJECT_REASONS } from '../utils/agentOrder';
import { notifyApplicationsChanged } from '../utils/appEvents';

export default function useApplicationReview({ onDone } = {}) {
  const { withAuth } = useAuth();
  const dialog = useDialog();
  const toast = useToast();
  const [busy, setBusy] = useState(null); // `${id}:approve` | `${id}:reject`
  const [rejecting, setRejecting] = useState(null);

  const approve = useCallback(
    async (app) => {
      setBusy(`${app.id}:approve`);
      try {
        await withAuth(adminApproveApplication, app.id);
        fetchAdminAgents(withAuth).catch(() => {}); // agen baru ikut masuk daftar
        notifyApplicationsChanged();
        toast.show({ tone: 'success', message: `${app.name} disetujui`, detail: 'Pemohon kini bisa pindah ke mode Agen' });
        onDone?.('approved', app);
      } catch (e) {
        dialog.alert('Gagal menyetujui', e.message, undefined, { tone: 'danger', label: 'Gagal', icon: 'alert-circle-outline' });
      } finally {
        setBusy(null);
      }
    },
    [withAuth, toast, dialog, onDone],
  );

  const reject = async (reason) => {
    const app = rejecting;
    if (!app) return;
    setBusy(`${app.id}:reject`);
    try {
      await withAuth(adminRejectApplication, app.id, reason);
      setRejecting(null);
      notifyApplicationsChanged();
      toast.show({ tone: 'remove', message: 'Pengajuan ditolak', detail: app.name });
      onDone?.('rejected', app);
    } catch (e) {
      setRejecting(null);
      toast.show({ tone: 'error', message: 'Gagal menolak pengajuan', detail: e.message });
    } finally {
      setBusy(null);
    }
  };

  const element = (
    <ReasonDialog
      visible={Boolean(rejecting)}
      title="Tolak pengajuan ini?"
      text="Pilih alasan. Pemohon melihat alasan ini di Profil dan bisa mengajukan ulang."
      reasons={APPLICATION_REJECT_REASONS}
      confirmLabel="Tolak pengajuan"
      loading={Boolean(rejecting) && busy === `${rejecting?.id}:reject`}
      onConfirm={reject}
      onClose={() => setRejecting(null)}
      testID="reject-application"
    />
  );

  return { approve, askReject: setRejecting, busy, dialog: element };
}
