import express, { Router } from 'express';
import CautionOrder, { ICautionOrder } from '../models/CautionOrder';
import { requireAuth } from '../middleware/auth';

const router = Router();

// All routes are protected by the shift auth middleware
router.use(requireAuth);

/**
 * GET /api/caution-orders
 * Query filters: ?shift=00-08&stationCode=SSC&section=...
 */
router.get('/', async (req: express.Request, res: express.Response) => {
  try {
    const { shift, stationCode, section } = req.query;
    const query: Record<string, unknown> = {};
    if (shift) query.shift = shift;
    if (stationCode) query.stationCode = stationCode;
    if (section) query.section = section;

    const orders = await CautionOrder.find(query).lean().sort({ startTime: 1 });
    return res.json(orders);
  } catch (error) {
    console.error('Error fetching caution orders:', error);
    return res.status(500).json({ error: 'Failed to fetch caution orders' });
  }
});

/**
 * POST /api/caution-orders
 * Body: stationCode, section, type, startTime, endTime, reason, shift
 * createdBy is taken from the authenticated user.
 */
router.post('/', async (req: express.Request, res: express.Response) => {
  try {
    const { stationCode, section, type, startTime, endTime, reason, shift } = req.body;

    if (!stationCode || !section || !type || !startTime || !endTime || !reason || !shift) {
      return res.status(400).json({
        error: 'stationCode, section, type, startTime, endTime, reason and shift are required',
      });
    }

    const order: Partial<ICautionOrder> = {
      stationCode: String(stationCode).toUpperCase(),
      section: String(section),
      type,
      startTime: new Date(startTime),
      endTime: new Date(endTime),
      reason: String(reason),
      shift,
      createdBy: req.user?.userId || 'unknown',
    };

    const created = await CautionOrder.create(order);
    return res.status(201).json(created);
  } catch (error: unknown) {
    console.error('Error creating caution order:', error);
    return res.status(400).json({ error: (error as Error).message || 'Failed to create caution order' });
  }
});

/**
 * DELETE /api/caution-orders/:id
 */
router.delete('/:id', async (req: express.Request, res: express.Response) => {
  try {
    const { id } = req.params;
    const order = await CautionOrder.findByIdAndDelete(id);
    if (!order) {
      return res.status(404).json({ error: 'Caution order not found' });
    }
    return res.json({ message: 'Caution order deleted', order });
  } catch (error) {
    console.error('Error deleting caution order:', error);
    return res.status(500).json({ error: 'Failed to delete caution order' });
  }
});

export default router;
