import * as mock from '../src/services/mockApi';

jest.setTimeout(60000);

const login = async (email) => (await mock.login(email, 'bolang2026')).token;

test('alur pesanan agen: menunggu → diterima → pembayaran → selesai', async () => {
  const traveler = await login('demo@bolang.id');
  const agent = await login('agen@bolang.id');
  const plans = await mock.getItineraries(traveler);
  const free = plans.find((p) => p.title === 'Susur gua & tebing') || plans[0];

  // rencana yang sudah punya pesanan aktif ditolak dengan ORDER_EXISTS
  const withOrder = plans.find((p) => p.title === 'Alam & Budaya Lembang');
  await expect(mock.createOrder(traveler, { agent_id: 'agt_parahyangan', itinerary_id: withOrder.id, whatsapp: '0812' })).rejects.toMatchObject({ code: 'ORDER_EXISTS' });

  // pesanan sebelumnya pada rencana ini ditolak, jadi boleh memesan lagi
  const order = await mock.createOrder(traveler, { agent_id: 'agt_sora', itinerary_id: free.id, people: 3, pickup_time: '07:30', pickup_point: 'Stasiun Bandung', whatsapp: '0812-3456-7890', estimate: { hours: 6 } });
  expect(order).toEqual(expect.objectContaining({ status: 'menunggu', people: 3, estimate: expect.objectContaining({ hours: 6, rate: 80000, total: 480000 }) }));
  expect(order.agent.whatsapp).toBeUndefined(); // wisatawan belum melihat WhatsApp agen

  const incoming = await mock.getAgentOrders(agent, { status: 'menunggu' });
  const seen = incoming.data.find((o) => o.id === order.id);
  expect(seen.traveler.whatsapp).toBeUndefined(); // agen belum melihat WhatsApp wisatawan

  await expect(mock.rejectOrder(agent, order.id, '')).rejects.toMatchObject({ code: 'REASON_REQUIRED' });
  const accepted = await mock.acceptOrder(agent, order.id);
  expect(accepted.traveler.whatsapp).toBe('6281234567890');
  expect(accepted.payment.agreed_price).toBe(480000);
  const mine = (await mock.getMyOrders(traveler, { itinerary_id: free.id })).data.find((o) => o.id === order.id);
  expect(mine.agent.whatsapp).toBe('6280000000001');

  const paid = await mock.updateOrderPayment(agent, order.id, { agreed_price: 450000, status: 'dp', amount_received: 200000, note: 'DP transfer' });
  expect(paid.payment).toEqual({ agreed_price: 450000, status: 'dp', amount_received: 200000, note: 'DP transfer' });
  const done = await mock.completeOrder(agent, order.id);
  expect(done.status).toBe('selesai');
  expect((await mock.getAgentOrders(agent, { status: 'selesai,ditolak' })).data.some((o) => o.id === order.id)).toBe(true);
});

test('akun bukan agen tidak bisa membuka pesanan agen; wisatawan bisa membatalkan pesanannya', async () => {
  const traveler = await login('demo@bolang.id');
  await expect(mock.getAgentOrders(traveler)).rejects.toMatchObject({ code: 'NOT_AGENT' });
  const plans = await mock.getItineraries(traveler);
  const anyPlan = plans.find((p) => p.title === 'Akhir pekan Ciwidey');
  const order = await mock.createOrder(traveler, { agent_id: 'agt_ciwidey', itinerary_id: anyPlan.id, whatsapp: '0812-3456-7890', estimate: { hours: 10 } });
  const cancelled = await mock.cancelOrder(traveler, order.id);
  expect(cancelled.status).toBe('dibatalkan');
});

test('alur pengajuan agen: ajukan → ditinjau → disetujui admin → akun punya agent_id', async () => {
  const user = await login('wisata@bolang.id');
  const admin = await login('demo@bolang.id');
  expect(await mock.getMyAgentApplication(user)).toBeNull();
  const body = { business_name: 'Rizky Tour', whatsapp: '0812-1111-2222', services: ['pemandu'], price_guide_per_hour: 35000, min_hours_per_day: 3 };
  const app = await mock.submitAgentApplication(user, body);
  expect(app).toEqual(expect.objectContaining({ status: 'menunggu', business_name: 'Rizky Tour', whatsapp: '6281211112222' }));
  await expect(mock.submitAgentApplication(user, body)).rejects.toMatchObject({ code: 'APPLICATION_PENDING' });
  await expect(mock.adminGetApplications(user)).rejects.toMatchObject({ code: 'FORBIDDEN' });

  const pending = await mock.adminGetApplications(admin);
  expect(pending.data.map((a) => a.id)).toContain(app.id);
  const res = await mock.adminApproveApplication(admin, app.id);
  expect(res.agent).toEqual(expect.objectContaining({ name: 'Rizky Tour', active: true, price_guide_per_hour: 35000 }));
  expect((await mock.getMe(user)).agent_id).toBe(res.agent.id);
  expect((await mock.getMyAgent(user)).name).toBe('Rizky Tour');
  expect((await mock.getAgents()).data.some((a) => a.id === res.agent.id)).toBe(true);
});

test('pengajuan ditolak menyimpan alasan; agen nonaktif tidak tampil untuk wisatawan', async () => {
  const admin = await login('demo@bolang.id');
  const rejected = await mock.adminRejectApplication(admin, 'app_1', 'Data usaha belum lengkap');
  expect(rejected).toEqual(expect.objectContaining({ status: 'ditolak', reason: 'Data usaha belum lengkap' }));
  const visible = (await mock.getAgents()).data.map((a) => a.id);
  expect(visible).not.toContain('agt_lembang');
  await mock.updateAgent(admin, 'agt_lembang', { active: true });
  expect((await mock.getAgents()).data.map((a) => a.id)).toContain('agt_lembang');
});
