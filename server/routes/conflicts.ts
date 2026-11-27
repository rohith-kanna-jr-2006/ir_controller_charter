import express from 'express';
import { detectConflicts } from '../../src/utils/conflictEngine';
import { TrainPath } from '../../types';

const router = express.Router();

router.post('/validate', (req, res) => {
  try {
    const { trains } = req.body as { trains: TrainPath[] };

    if (!trains || !Array.isArray(trains)) {
      return res.status(400).json({ error: 'trains array is required' });
    }

    // Default coordinate getter: time->ms, km->km
    const conflicts = detectConflicts(trains, (stop) => ({
      x: stop.arrivalTime instanceof Date ? stop.arrivalTime.getTime() : new Date(stop.arrivalTime).getTime(),
      y: stop.km ?? 0,
    }));

    return res.json({ conflicts, count: conflicts.length });
  } catch (error: any) {
    console.error('Conflict validation error:', error);
    return res.status(500).json({ error: error.message || 'Internal server error' });
  }
});

export default router;
