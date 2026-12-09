import { View, StyleSheet } from 'react-native';
import AppText from './AppText';

// Logo agen berupa inisial berwarna (mis. "ST" untuk Sora Trip Bandung).
//   <AgentAvatar agent={agent} size={48} radius={16} />
export default function AgentAvatar({ agent, size = 48, radius = 16, textVariant = 'title' }) {
  const color = agent?.color || '#2F7D5B';
  return (
    <View style={[styles.box, { width: size, height: size, borderRadius: radius, backgroundColor: `${color}1F` }]}>
      <AppText variant={textVariant} color={color}>
        {agent?.initials || '?'}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', justifyContent: 'center' },
});
