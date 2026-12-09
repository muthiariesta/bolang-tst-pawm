import { createContext, useContext, useMemo, useState } from 'react';

const PlanContext = createContext(null);

// State global "rencana yang sedang disusun": tempat yang dipilih dari Katalog Tempat
// dan tempat makan dari Bandung Xplore (foods).
// Dibaca di Jelajahi (tombol +), Detail Tempat (Tambah ke rencana), Buat Itinerary, dan badge tab.
export function PlanProvider({ children }) {
  const [selectedIds, setSelectedIds] = useState([]);
  const [placesById, setPlacesById] = useState({}); // cache objek tempat untuk ditampilkan

  const remember = (place) => {
    if (place?.id) setPlacesById((prev) => ({ ...prev, [place.id]: place }));
  };

  const isSelected = (id) => selectedIds.includes(id);

  const toggle = (place) => {
    remember(place);
    setSelectedIds((prev) => (prev.includes(place.id) ? prev.filter((x) => x !== place.id) : [...prev, place.id]));
  };

  const add = (place) => {
    remember(place);
    setSelectedIds((prev) => (prev.includes(place.id) ? prev : [...prev, place.id]));
  };

  const remove = (id) => setSelectedIds((prev) => prev.filter((x) => x !== id));

  // Dari template: ganti seluruh pilihan
  const replace = (ids, places = []) => {
    places.forEach(remember);
    setSelectedIds([...new Set(ids)]);
  };

  // Tempat makan dari Bandung Xplore (kartu kuliner, tombol +). Disimpan terpisah dari tempat katalog
  // karena backend menambahkannya lewat POST /itineraries/{id}/meals setelah itinerary dibuat.
  const [foods, setFoods] = useState([]);
  const isFoodSelected = (id) => foods.some((f) => f.id === id);
  const toggleFood = (food) =>
    setFoods((prev) => (prev.some((f) => f.id === food.id) ? prev.filter((f) => f.id !== food.id) : [...prev, food]));
  const removeFood = (id) => setFoods((prev) => prev.filter((f) => f.id !== id));

  const clear = () => {
    setSelectedIds([]);
    setFoods([]);
  };

  const value = useMemo(
    () => ({
      selectedIds, placesById, isSelected, toggle, add, remove, replace, clear, remember,
      foods, isFoodSelected, toggleFood, removeFood,
      count: selectedIds.length + foods.length,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selectedIds, placesById, foods],
  );

  return <PlanContext.Provider value={value}>{children}</PlanContext.Provider>;
}

export function usePlan() {
  return useContext(PlanContext);
}
