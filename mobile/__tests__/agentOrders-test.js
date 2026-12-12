import * as mock from '../src/services/mockApi';

jest.setTimeout(60000);

const login = async (email) => (await mock.login(email, 'bolang2026')).token;

test('alur pesanan agen: menunggu → diterima → pembayaran → selesai', async () => {
  const traveler = await login('demo@bolang.id');
  const agent = await login('agen@bolang.id');
  const plans = await mock.getItineraries(traveler);
  const free = plans.find((p) => p.title === 'Susur gua & tebing');

  // rencana yang masih punya pesanan menunggu tidak bisa dipesan lagi
  const withOrder = plans.find((p) => p.title === 'Alam & Budaya Lembang');
  await expect(
    mock.createBooking(traveler, { agent_id: 'agt_parahyangan', itinerary_id: withOrder.id, people: 2, pickup_point: 'Stasiun Bandung', whatsapp: '0812-3456-7890' }),
  ).rejects.toMatchObject({ code: 'BOOKING_EXISTS' });

  // pesanan sebelumnya pada rencana ini ditolak, jadi boleh memesan lagi
  const order = await mock.createBooking(traveler, { agent_id: 'agt_sora', itinerary_id: free.id, people: 3, pickup_time: '07:30', pickup_point: 'Stasiun Bandung', whatsapp: '0812-3456-7890' });
  expect(order).toEqual(expect.objectContaining({ status: 'menunggu', people: 3, payment_status: 'belum' }));
  expect(order.estimate.rate_per_hour).toBe(80000); // pemandu 30.000 + transportasi 50.000 per jam
  expect(order.estimate.total).toBe(order.estimate.total_hours * 80000);
  expect(order.agent.whatsapp).toBeNull(); // wisatawan belum melihat WhatsApp agen

  const incoming = await mock.getAgentBookings(agent, { status: 'menunggu' });
  const seen = incoming.data.find((o) => o.id === order.id);
  expect(seen.whatsapp).toBeNull(); // agen belum melihat WhatsApp wisatawan
  expect(seen.traveler_name).toBe('Sari Wulandari');

  await expect(mock.agentActBooking(agent, order.id, { action: 'tolak' })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
  const accepted = await mock.agentActBooking(agent, order.id, { action: 'terima' });
  expect(accepted.status).toBe('diterima');
  expect(accepted.whatsapp).toBe('6281234567890');
  const mine = (await mock.getBookings(traveler, { itinerary_id: free.id })).data.find((o) => o.id === order.id);
  expect(mine.agent.whatsapp).toBe('6280000000001');

  const paid = await mock.agentBookingPayment(agent, order.id, { payment_status: 'dp', final_price: 450000, paid_amount: 200000, note: 'DP transfer' });
  expect(paid).toEqual(expect.objectContaining({ final_price: 450000, payment_status: 'dp', paid_amount: 200000, payment_note: 'DP transfer' }));
  const done = await mock.agentActBooking(agent, order.id, { action: 'selesai' });
  expect(done.status).toBe('selesai');
  expect((await mock.getAgentBookings(agent, { status: 'riwayat' })).data.some((o) => o.id === order.id)).toBe(true);
});

test('akun bukan agen tidak bisa membuka pesanan agen; wisatawan bisa membatalkan pesanannya', async () => {
  const traveler = await login('demo@bolang.id');
  await expect(mock.getAgentBookings(traveler)).rejects.toMatchObject({ code: 'NOT_AGENT' });
  const plans = await mock.getItineraries(traveler);
  const anyPlan = plans.find((p) => p.title === 'Akhir pekan Ciwidey');
  const order = await mock.createBooking(traveler, { agent_id: 'agt_ciwidey', itinerary_id: anyPlan.id, people: 2, pickup_point: 'Terminal Leuwipanjang', whatsapp: '0812-3456-7890' });
  const cancelled = await mock.patchBooking(traveler, order.id, { status: 'dibatalkan' });
  expect(cancelled.status).toBe('dibatalkan');
});

test('alur pengajuan agen: ajukan → ditinjau → disetujui admin → akun punya agent_id', async () => {
  const user = await login('wisata@bolang.id');
  const admin = await login('demo@bolang.id');
  await expect(mock.getMyAgentApplication(user)).rejects.toMatchObject({ code: 'NOT_FOUND' });
  const body = { name: 'Rizky Tour', whatsapp: '0812-1111-2222', services: ['pemandu'], price_guide_per_hour: 35000, min_hours: 3 };
  const app = await mock.submitAgentApplication(user, body);
  expect(app).toEqual(expect.objectContaining({ status: 'ditinjau' }));
  expect(app.data).toEqual(expect.objectContaining({ name: 'Rizky Tour', whatsapp: '6281211112222', min_hours: 3 }));
  await expect(mock.submitAgentApplication(user, body)).rejects.toMatchObject({ code: 'APPLICATION_PENDING' });
  await expect(mock.adminGetApplications(user)).rejects.toMatchObject({ code: 'FORBIDDEN' });

  const pending = await mock.adminGetApplications(admin, { status: 'ditinjau' });
  expect(pending.data.map((a) => a.id)).toContain(app.id);
  const res = await mock.reviewApplication(admin, app.id, { action: 'setujui' });
  expect(res.status).toBe('disetujui');
  expect((await mock.getMe(user)).agent_id).toBe(res.agent_id);
  expect((await mock.getMyAgentApplication(user)).status).toBe('disetujui');
  const listed = (await mock.getAgents()).data.find((a) => a.id === res.agent_id);
  expect(listed).toEqual(expect.objectContaining({ name: 'Rizky Tour', price_guide_per_hour: 35000, min_hours: 3 }));
});

test('pengajuan ditolak wajib beralasan; admin tidak bisa menghapus agen yang punya pesanan aktif', async () => {
  const admin = await login('demo@bolang.id');
  await expect(mock.reviewApplication(admin, 'ap_1', { action: 'tolak' })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
  const rejected = await mock.reviewApplication(admin, 'ap_1', { action: 'tolak', reason: 'Data usaha belum lengkap' });
  expect(rejected).toEqual(expect.objectContaining({ status: 'ditolak', reject_reason: 'Data usaha belum lengkap' }));

  // Sora masih punya pesanan menunggu dari data contoh
  await expect(mock.deleteAgent(admin, 'agt_sora')).rejects.toMatchObject({ code: 'AGENT_HAS_ACTIVE_BOOKINGS' });
  await mock.deleteAgent(admin, 'agt_lembang');
  expect((await mock.getAgents()).data.map((a) => a.id)).not.toContain('agt_lembang');
});
