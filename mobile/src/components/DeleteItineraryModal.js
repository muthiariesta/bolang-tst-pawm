import AppModal from './AppModal';
import AppText from './AppText';

// Pop-up konfirmasi hapus itinerary bergaya Bolang (pengganti Alert bawaan).
// Dipakai di Rencana Saya (ikon tempat sampah di kartu) & Detail Rencana.
//   <DeleteItineraryModal visible title="Curug Dago & 2 tempat lain" dateLabel="20–21 Des 2026"
//     loading={busy} onConfirm={...} onClose={...} />
export default function DeleteItineraryModal({ visible, title, dateLabel, loading = false, onConfirm, onClose }) {
  return (
    <AppModal
      visible={visible}
      onClose={onClose}
      tone="danger"
      title="Hapus itinerary ini?"
      primary={{ title: 'Ya, hapus', icon: 'trash-outline', variant: 'danger', onPress: onConfirm, loading, testID: 'btn-confirm-delete' }}
      secondary={{ title: 'Batal', onPress: onClose, testID: 'btn-cancel-delete' }}
      testID="delete-modal"
    >
      <AppText variant="body" color="textSecondary" align="center">
        Itinerary akan dihapus permanen dan tidak bisa dikembalikan.
      </AppText>
    </AppModal>
  );
}
