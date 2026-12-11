import { View, StyleSheet } from 'react-native';
import AdminOnly from '../components/AdminOnly';
import AgentBusinessForm from '../components/AgentBusinessForm';
import CardActions from '../components/CardActions';
import HeaderBar from '../components/HeaderBar';
import InfoNote from '../components/InfoNote';
import Screen from '../components/Screen';
import useApplicationReview from '../hooks/useApplicationReview';
import { agentFormValues } from '../data/agents';
import { formatDateWithYear } from '../utils/format';
import { MAX_WIDTH } from '../theme/layout';

function DetailPengajuan({ navigation, route }) {
  const app = route.params?.application;
  const review = useApplicationReview({ onDone: () => navigation.goBack() });
  const applicant = app?.applicant;
  const created = app?.createdAt ? `, pada ${formatDateWithYear(app.createdAt.slice(0, 10)).replace(/^\w+, /, '')}` : '';
  const pending = app?.status === 'menunggu';

  return (
    <View style={styles.root}>
      <Screen
        keyboard
        maxWidth={MAX_WIDTH.form}
        gap={14}
        header={<HeaderBar title="Detail pengajuan" onBack={() => navigation.goBack()} />}
        footer={
          pending ? (
            <CardActions
              actions={[
                { title: 'Tolak', tone: 'danger', onPress: () => review.askReject(app), disabled: Boolean(review.busy), testID: 'btn-reject-application' },
                { title: 'Setujui', icon: 'checkmark', onPress: () => review.approve(app), loading: review.busy === `${app.id}:approve`, disabled: Boolean(review.busy), testID: 'btn-approve-application' },
              ]}
            />
          ) : null
        }
      >
        <InfoNote tone="green" icon="shield-checkmark-outline">
          {`Diajukan ${[applicant?.name, applicant?.email].filter(Boolean).join(', ') || 'pengguna Bolang'}${created}. Hubungi nomor WhatsApp usaha untuk memastikan usahanya nyata sebelum menyetujui.`}
        </InfoNote>
        {app ? <AgentBusinessForm values={agentFormValues(app)} editable={false} /> : null}
      </Screen>
      {review.dialog}
    </View>
  );
}

export default function AdminDetailPengajuanScreen(props) {
  return (
    <AdminOnly title="Detail pengajuan" navigation={props.navigation}>
      {() => <DetailPengajuan {...props} />}
    </AdminOnly>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});
