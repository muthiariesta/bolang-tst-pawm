import { useState } from 'react';
import AgentBusinessForm from '../components/AgentBusinessForm';
import Button from '../components/Button';
import HeaderBar from '../components/HeaderBar';
import InfoNote from '../components/InfoNote';
import Screen from '../components/Screen';
import StateView from '../components/StateView';
import useApi from '../hooks/useApi';
import useForm from '../hooks/useForm';
import { useAuth } from '../context/AuthContext';
import { useDialog } from '../context/DialogContext';
import { getMyAgent, submitAgentApplication } from '../services/ApiService';
import { agentFormValues, toApplicationBody } from '../data/agents';
import { validateAgentApplication } from '../utils/validators';
import { notifyApplicationsChanged } from '../utils/appEvents';
import { MAX_WIDTH } from '../theme/layout';

export default function AjukanAgenScreen({ navigation, route }) {
  if (route.params?.view === 'agent') return <DataUsaha navigation={navigation} />;
  return <FormPengajuan navigation={navigation} previous={route.params?.previous} />;
}

function FormPengajuan({ navigation, previous }) {
  const { user, withAuth } = useAuth();
  const dialog = useDialog();
  const [sending, setSending] = useState(false);
  const { values, errors, setValue, handleSubmit } = useForm(agentFormValues(previous), validateAgentApplication);

  const send = async (v) => {
    setSending(true);
    try {
      await withAuth(submitAgentApplication, toApplicationBody(v));
      notifyApplicationsChanged();
      dialog.alert(
        'Pengajuan terkirim',
        `Admin meninjau ${v.name.trim()}, biasanya 1 sampai 2 hari kerja. Statusnya bisa kamu lihat di Profil.`,
        [{ text: 'Kembali ke Profil', onPress: () => navigation.goBack() }],
        { tone: 'primary', label: 'Mitra agen', icon: 'briefcase-outline' },
      );
    } catch (e) {
      dialog.alert('Pengajuan belum terkirim', e.details?.message || e.message, undefined, { tone: 'danger', label: 'Gagal', icon: 'alert-circle-outline' });
    } finally {
      setSending(false);
    }
  };

  return (
    <Screen
      keyboard
      maxWidth={MAX_WIDTH.form}
      gap={14}
      header={<HeaderBar title="Ajukan jadi agen" onBack={() => navigation.goBack()} />}
      footer={<Button title="Kirim pengajuan" onPress={handleSubmit(send)} loading={sending} testID="btn-send-application" />}
    >
      <InfoNote tone="green" icon="shield-checkmark-outline">
        {`Pengajuan menggunakan akun${user?.email ? ` ${user.email}` : ' ini'}. Setelah disetujui admin, kamu bisa pindah ke mode Agen tanpa membuat akun baru.`}
      </InfoNote>
      {previous?.reason ? (
        <InfoNote tone="red" icon="alert-circle-outline">
          {`Pengajuan sebelumnya ditolak: ${previous.reason}.`}
        </InfoNote>
      ) : null}
      <AgentBusinessForm values={values} errors={errors} onChange={setValue} />
    </Screen>
  );
}

function DataUsaha({ navigation }) {
  const { withAuth } = useAuth();
  const { data, loading, error, reload } = useApi(() => withAuth(getMyAgent), []);
  return (
    <Screen maxWidth={MAX_WIDTH.form} gap={14} header={<HeaderBar title="Data usaha" onBack={() => navigation.goBack()} />}>
      {!data ? (
        <StateView loading={loading} error={error} onRetry={reload} />
      ) : (
        <>
          <InfoNote tone="green" icon="information-circle-outline">
            Data ini tampil di kartu agen untuk wisatawan. Hubungi admin Bolang bila ingin mengubahnya.
          </InfoNote>
          <AgentBusinessForm values={agentFormValues(data)} editable={false} />
        </>
      )}
    </Screen>
  );
}
