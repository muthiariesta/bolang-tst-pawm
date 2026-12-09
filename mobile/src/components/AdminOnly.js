import { View, StyleSheet } from 'react-native';
import HeaderBar from './HeaderBar';
import StateView from './StateView';
import { useAuth } from '../context/AuthContext';
import { COLORS } from '../theme/colors';

// Penjaga layar khusus admin. Lapis kedua setelah AppNavigator (yang hanya mendaftarkan
// layar admin untuk akun admin): bila layar tetap terbuka oleh akun lain (mis. tautan lama
// atau sesi berganti), isinya tidak dirender sama sekali.
//   <AdminOnly title="Detail Agen" navigation={navigation}>{() => <Isi />}</AdminOnly>
export default function AdminOnly({ title, navigation, children }) {
  const { isAdmin } = useAuth();
  if (!isAdmin) {
    return (
      <View style={styles.root} testID="admin-only-locked">
        <HeaderBar title={title} onBack={navigation?.canGoBack?.() ? () => navigation.goBack() : undefined} />
        <StateView empty emptyIcon="lock-closed-outline" emptyTitle="Khusus admin tim" emptyText="Layar ini hanya bisa dibuka oleh akun berperan admin." />
      </View>
    );
  }
  return typeof children === 'function' ? children() : children;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.background },
});
