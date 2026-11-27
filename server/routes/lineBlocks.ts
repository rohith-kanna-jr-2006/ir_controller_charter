import express, { Router } from 'express';
import LineBlock, { ILineBlock } from '../models/LineBlock';
import { requireAuth } from '../middleware/auth';

const router = Router();

// All routes are protected by the shift auth middleware
router.use(requireAuth);

/**
 * GET /api/line-blocks
 * Query filters: ?shift=00-08&section=...&status=ACTIVE
 */
router.get('/', async (req: express.Request, res: express.Response) => {
  try {
    const { shift, section, status } = req.query;
    const query: Record<string, unknown> = {};
    if (shift) query.shift = shift;
    if (section) query.section = section;
    if (status) query.status = status;

    const blocks = await LineBlock.find(query).lean().sort({ startKm: 1 });
    return res.json(blocks);
  } catch (error) {
    console.error('Error fetching line blocks:', error);
    return res.status(500).json({ error: 'Failed to fetch line blocks' });
  }
});

/**
 * POST /api/line-blocks
 * Body: section, blockType, startKm, endKm, direction, shift (status defaults to ACTIVE)
 */
router.post('/', async (req: express.Request, res: express.Response) => {
  try {
    const { section, blockType, startKm, endKm, direction, shift, status } = req.body;

    if (!section || !blockType || startKm == null || endKm == null || !direction || !shift) {
      return res.status(400).json({
        error: 'section, blockType, startKm, endKm, direction and shift are required',
      });
    }

    if (endKm < startKm) {
      return res.status(400).json({ error: 'endKm must be greater than or equal to startKm' });
    }

    const block: Partial<ILineBlock> = {
      section: String(section),
      blockType,
      startKm: Number(startKm),
      endKm: Number(endKm),
      direction,
      shift,
      status: status || 'ACTIVE',
    };

    const created = await LineBlock.create(block);
    return res.status(201).json(created);
  } catch (error: unknown) {
    console.error('Error creating line block:', error);
    return res.status(400).json({ error: (error as Error).message || 'Failed to create line block' });
  }
});

/**
 * PATCH /api/line-blocks/:id
 * Partial update; commonly used to flip status to COMPLETED / CANCELLED.
 */
router.patch('/:id', async (req: express.Request, res: express.Response) => {
  try {
    const { id } = req.params;
    const allowed: Array<keyof ILineBlock> = ['blockType', 'startKm', 'endKm', 'direction', 'status', 'shift'];
    const updates: Record<string, unknown> = {};
    allowed.forEach(field => {
      if (req.body[field] !== undefined) updates[field] = req.body[field];
    });

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: 'No valid fields provided to update' });
    }

    if (updates.endKm !== undefined && updates.startKm !== undefined && Number(updates.endKm) < Number(updates.startKm)) {
      return res.status(400).json({ error: 'endKm must be greater than or equal to startKm' });
    }

    const updated = await LineBlock.findByIdAndUpdate(id, updates, { new: true });
    if (!updated) {
      return res.status(404).json({ error: 'Line block not found' });
    }
    return res.json(updated);
  } catch (error: unknown) {
    console.error('Error updating line block:', error);
    return res.status(400).json({ error: (error as Error).message || 'Failed to update line block' });
  }
});

/**
 * DELETE /api/line-blocks/:id
 */
router.delete('/:id', async (req: express.Request, res: express.Response) => {
  try {
    const { id } = req.params;
    const block = await LineBlock.findByIdAndDelete(id);
    if (!block) {
      return res.status(404).json({ error: 'Line block not found' });
    }
    return res.json({ message: 'Line block deleted', block });
  } catch (error) {
    console.error('Error deleting line block:', error);
    return res.status(500).json({ error: 'Failed to delete line block' });
  }
});

export default router;
