import { useEffect, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import AppModal from './AppModal';
import AppText from './AppText';
import Chip from './Chip';

export default function ReasonDialog({ visible, title, text, reasons = [], confirmLabel = 'Tolak', onConfirm, onClose, loading = false, testID = 'reason-dialog' }) {
  const [reason, setReason] = useState(reasons[0] || null);
  useEffect(() => {
    if (visible) setReason(reasons[0] || null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);
  return (
    <AppModal
      visible={visible}
      onClose={onClose}
      tone="danger"
      title={title}
      primary={{ title: confirmLabel, variant: 'danger', onPress: () => reason && onConfirm?.(reason), loading, disabled: !reason, testID: `${testID}-confirm` }}
      secondary={{ title: 'Batal', variant: 'outline', onPress: onClose, testID: `${testID}-cancel` }}
      testID={testID}
    >
      {text ? (
        <AppText variant="bodySm" color="textSecondary">
          {text}
        </AppText>
      ) : null}
      <View style={styles.reasons} accessibilityRole="radiogroup">
        {reasons.map((r, i) => (
          <Chip key={r} label={r} icon={reason === r ? 'checkmark' : undefined} selected={reason === r} onPress={() => setReason(r)} testID={`${testID}-reason-${i}`} />
        ))}
      </View>
    </AppModal>
  );
}

const styles = StyleSheet.create({
  reasons: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
});
