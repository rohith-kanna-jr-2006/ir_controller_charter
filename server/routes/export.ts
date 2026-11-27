import express, { Router } from 'express';
import CautionOrder from '../models/CautionOrder';
import LineBlock from '../models/LineBlock';
import { requireAuth } from '../middleware/auth';

const router = Router();

// All export routes are auth-protected; only the issuing controller/admin may pull reports
router.use(requireAuth);

/**
 * GET /api/export/shift-report?shift=00-08&stationCode=...
 * Assembles the handover bundle: active caution orders + line blocks for a shift.
 * The server ships structured data only; the browser renders the printable
 * document (native print-to-PDF) — see src/services/export.ts.
 */
router.get('/shift-report', async (req: express.Request, res: express.Response) => {
  try {
    const { shift, stationCode } = req.query as { shift?: string; stationCode?: string };
    if (!shift) return res.status(400).json({ error: 'shift query param is required' });

    const coQuery: Record<string, unknown> = { shift };
    const lbQuery: Record<string, unknown> = { shift, status: 'ACTIVE' };
    if (stationCode) {
      coQuery.stationCode = stationCode;
      lbQuery.section = stationCode;
    }

    const [cautionOrders, lineBlocks] = await Promise.all([
      CautionOrder.find(coQuery).lean().sort({ startTime: 1 }),
      LineBlock.find(lbQuery).lean().sort({ startKm: 1 }),
    ]);

    return res.json({
      shift,
      stationCode: stationCode || null,
      generatedAt: new Date().toISOString(),
      generatedBy: req.user?.userId,
      cautionOrders,
      lineBlocks,
    });
  } catch (error) {
    console.error('Error assembling shift report:', error);
    return res.status(500).json({ error: 'Failed to assemble shift report' });
  }
});

export default router;
