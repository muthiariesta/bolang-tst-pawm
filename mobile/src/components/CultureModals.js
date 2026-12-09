import AppModal from './AppModal';
import AppText from './AppText';
import { eventDayLabel, eventScheduleLabel, eventSettingIcon, eventSettingLabel } from '../utils/events';
import { formatKm } from '../utils/format';

// Pop-up konteks budaya dengan pola Figma 25 (AppModal):
//   EventDetailModal → acara dari Kalender Budaya (pengumuman, kalender acara, Detail Itinerary)
//   StoryDetailModal → kisah dari Kisah & Kalender Budaya (Detail Tempat)

export function EventDetailModal({ event, onClose, onOpenPlace, onBack }) {
  const e = event;
  const setting = e ? eventSettingLabel(e) : null;
  return (
    <AppModal
      visible={!!e}
      onClose={onClose}
      tone="acara"
      title={e?.title}
      // Hari & Indoor/Outdoor sebagai teks keterangan biasa (bukan pil) supaya tidak terkesan bisa diklik
      meta={e ? [{ icon: 'today-outline', text: eventDayLabel(e), strong: true }, setting ? { icon: eventSettingIcon(e), text: setting, strong: true } : null] : []}
      points={
        e
          ? [
              { icon: 'calendar-outline', text: eventScheduleLabel(e) },
              e.location_text ? { icon: 'location-outline', text: e.location_text } : null,
              e.summary ? { icon: 'information-circle-outline', text: e.summary } : null,
            ]
          : []
      }
      primary={e?.place_id && onOpenPlace ? { title: 'Lihat tempat', icon: 'location-outline', onPress: () => onOpenPlace(e.place_id), testID: 'btn-event-place' } : onBack ? null : { title: 'Tutup', variant: 'outline', onPress: onClose }}
      secondary={onBack ? { title: 'Kembali ke pengumuman', onPress: onBack, testID: 'btn-event-back' } : null}
      testID="event-modal"
    />
  );
}

const STORY_TYPES = { legenda: 'Legenda', sejarah: 'Sejarah', cerita_rakyat: 'Cerita rakyat', mitos: 'Mitos', tradisi: 'Tradisi', kuliner: 'Kuliner' };

// relatedPlace + onOpenPlace: tombol "Lihat tempat" ke Detail Tempat terkait (sama dengan pop-up acara).
export function StoryDetailModal({ story, placeName, onClose, relatedPlace, onOpenPlace }) {
  const s = story;
  const type = s?.type ? STORY_TYPES[s.type] || String(s.type).replace(/[_-]+/g, ' ') : 'Kisah';
  const where = s?.distance_km != null ? (s.near ? `${formatKm(s.distance_km)} dari ${placeName || 'tempat ini'}` : `${formatKm(s.distance_km)} dari tempat ini`) : 'Di wilayah yang sama';
  return (
    <AppModal
      visible={!!s}
      onClose={onClose}
      tone="kisah"
      title={s?.title}
      // Jenis kisah & jarak sebagai teks keterangan (sama dengan pop-up acara); tutup cukup lewat tombol silang
      metaColumn
      meta={s ? [{ icon: 'book-outline', text: type.charAt(0).toUpperCase() + type.slice(1), strong: true }, { icon: 'location-outline', text: where, strong: true }] : []}
      primary={
        relatedPlace && onOpenPlace
          ? { title: 'Lihat tempat', icon: 'location-outline', onPress: () => onOpenPlace(relatedPlace), accessibilityLabel: `Lihat ${relatedPlace.name}`, testID: 'btn-story-place' }
          : null
      }
      testID="story-modal"
    >
      {/* teks kisah tampil utuh; pop-up bisa di-scroll bila kisahnya panjang */}
      <AppText variant="body" color="textSecondary" style={{ lineHeight: 24 }}>
        {s?.summary || 'Ringkasan kisah ini belum tersedia.'}
      </AppText>
    </AppModal>
  );
}
