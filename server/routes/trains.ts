import express, { Router, Request, Response } from 'express';
import { Train, ITrain } from '../models/Train';

const router = Router();

/*
 * GET /api/trains
 * Fetch all trains with optional filtering
 */
router.get('/', async (req: Request, res: Response) => {
  try {
    const { type, trainNumber } = req.query;
    
    let query: any = {};
    if (type) query.type = type;
    if (trainNumber) query.trainNumber = { $regex: trainNumber, $options: 'i' };

    // Use .lean() for faster, read-only JSON objects which reduce Mongoose overhead significantly
    let trains = await Train.find(query).lean(); 
    
    // Pre-calculate numerical priority for efficient sorting to prevent event-loop blocking
    // We sort primarily by the priority level (P1 < P2 < P5) and then by trainNumber
    trains.sort((a: any, b: any) => {
      const pA = parseInt((a.priority || 'P9').toString().replace(/\D/g, ''), 10) || 9;
      const pB = parseInt((b.priority || 'P9').toString().replace(/\D/g, ''), 10) || 9;
      
      if (pA !== pB) return pA - pB;

      // Safe date comparison
      const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      if (timeA !== timeB) return timeB - timeA;

      return (a.trainNumber || '').localeCompare(b.trainNumber || '', undefined, { numeric: true });
    });

    res.json(trains);
  } catch (error) {
    console.error('Error fetching trains:', error);
    res.status(500).json({ error: 'Failed to fetch trains' });
  }
});

/*
 * GET /api/trains/:id
 * Fetch a single train by ID
 */
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const train = await Train.findOne({ 
      $or: [{ id: id }, { trainNumber: id }] 
    });
    if (!train) {
      return res.status(404).json({ error: 'Train not found' });
    }
    res.json(train);
  } catch (error) {
    console.error('Error fetching train:', error);
    res.status(500).json({ error: 'Failed to fetch train' });
  }
});

/**
 * Helper to clean and validate train data
 */
const validateAndCleanTrainData = (data: any): any => {
  const { trainNumber, trainName, type, priority, direction, daysOfService, stops } = data;

  // Step 1: Basic validation
  if (!trainNumber || !trainName) {
    throw new Error('trainNumber and trainName are required');
  }

  if (!stops || !Array.isArray(stops) || stops.length < 2) {
    throw new Error('At least 2 stops are required');
  }

  // Step 2: Data Cleaning & Stop Validation
  const timeRegex = /^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/;
  
  let validStops = stops
    .map((stop: any, index: number) => {
      // Normalize station names
      const stationNameClean = stop.stationName ? stop.stationName.trim().replace(/\s+/g, ' ') : '';
      const stationCodeClean = stop.stationCode ? stop.stationCode.trim().toUpperCase() : '';

      // Add internal fields for front-end compatibility
      // BASE DATE: Use a stable UTC one (2026-01-01T00:00:00Z)
      // This BASE date is for STORAGE consistency, UI shifts it anyway.
      // BASE DATE: Use a stable UTC one (2026-01-01T00:00:00Z)
      const stableBase = new Date('2026-01-01T00:00:00Z');
      const stopDay = stop.day || 1;
      
      const [aH, aM] = (stop.arrival || '00:00').split(':').map(Number);
      const [dH, dM] = (stop.departure || '00:00').split(':').map(Number);
      
      // IST OFFSET: +5:30 hours in ms (5.5 * 3600 * 1000)
      const IST_OFFSET = 19800000;

      // Construct dates: Use explicit +05:30 offset for Indian Standard Time
      const formatDay = stopDay.toString().padStart(2, '0');
      const arrivalDate = (stop.arrivalTime && !isNaN(new Date(stop.arrivalTime).getTime())) 
        ? new Date(stop.arrivalTime) 
        : new Date(`2026-01-${formatDay}T${stop.arrival || '00:00'}:00+05:30`);

      const departureDate = (stop.departureTime && !isNaN(new Date(stop.departureTime).getTime())) 
        ? new Date(stop.departureTime) 
        : new Date(`2026-01-${formatDay}T${stop.departure || '00:00'}:00+05:30`);

      return {
        ...stop,
        stationName: stationNameClean,
        stationCode: stationCodeClean,
        sequence: stop.sequence || index + 1,
        stationId: stop.stationId || stationCodeClean,
        arrivalTime: arrivalDate,
        departureTime: departureDate
      };
    })
    .filter((stop: any) => {
      // Remove invalid stops
      if (!stop.stationCode || !stop.stationName) return false;
      if (!timeRegex.test(stop.arrival) || !timeRegex.test(stop.departure)) return false;
      return true;
    });

  // Remove duplicate stops (same station code and sequence)
  const uniqueStops = [];
  const seenStops = new Set();
  for (const stop of validStops) {
    const key = `${stop.stationCode}-${stop.sequence}`;
    if (!seenStops.has(key)) {
      seenStops.add(key);
      uniqueStops.push(stop);
    }
  }

  // Ensure stops are in correct sequence order
  uniqueStops.sort((a, b) => a.sequence - b.sequence);

  if (uniqueStops.length < 2) {
    throw new Error('At least 2 valid stops are required after cleaning');
  }

  // Recalculate day values using time progression if needed
  // (Assuming day 1 as start if not provided, and incrementing if arrival < previous departure)
  let currentDay = uniqueStops[0].day || 1;
  for (let i = 0; i < uniqueStops.length; i++) {
    if (i > 0) {
      const prevStop = uniqueStops[i - 1];
      const currentStop = uniqueStops[i];
      
      const prevDep = prevStop.departure.split(':').map(Number);
      const currArr = currentStop.arrival.split(':').map(Number);
      
      const prevDepMins = prevDep[0] * 60 + prevDep[1];
      const currArrMins = currArr[0] * 60 + currArr[1];
      
      if (currArrMins < prevDepMins) {
        currentDay++;
      }
    }
    uniqueStops[i].day = currentDay;
    
      // SYNC DATES: Ensure ISO dates match the potentially recalculated day
    // Use explicit +05:30 offset for IST wall clock consistency
    const formatDay = currentDay.toString().padStart(2, '0');
    uniqueStops[i].arrivalTime = new Date(`2026-01-${formatDay}T${uniqueStops[i].arrival || '00:00'}:00+05:30`);
    uniqueStops[i].departureTime = new Date(`2026-01-${formatDay}T${uniqueStops[i].departure || '00:00'}:00+05:30`);
  }

  return {
    id: data.id || trainNumber, // fallback to trainNumber for id
    trainNumber,
    trainName,
    type: type || 'Express',
    priority: priority || 'P5',
    direction,
    daysOfService: daysOfService || [0, 1, 2, 3, 4, 5, 6],
    stops: uniqueStops,
    color: data.color
  };
};

/*
 * POST /api/trains
 * Create/Update a train with cleaning and validation
 */
router.post('/', async (req: Request, res: Response) => {
  try {
    const cleanedData = validateAndCleanTrainData(req.body);

    // Upsert based on trainNumber instead of id
    // Upsert based on id
    const train = await Train.findOneAndUpdate(
      { id: cleanedData.id },
      cleanedData,
      { new: true, upsert: true, runValidators: true }
    );
    res.status(201).json(train);
  } catch (error: any) {
    console.error('Error creating/updating train:', error);
    res.status(400).json({ error: error.message || 'Failed to create or update train' });
  }
});

/*
 * PUT /api/trains/:id
 * Update an existing train (upsert)
 */
router.put('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const cleanedData = validateAndCleanTrainData(req.body);

    const train = await Train.findOneAndUpdate(
      { $or: [{ id: id }, { trainNumber: cleanedData.trainNumber }] },
      cleanedData,
      { new: true, upsert: true, runValidators: true }
    );

    res.json(train);
  } catch (error: any) {
    console.error('Error updating train:', error);
    res.status(400).json({ error: error.message || 'Failed to update train' });
  }
});

/*
 * DELETE /api/trains/:id
 * Delete a train by ID
 */
router.delete('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    // Match by the custom id field directly (not Mongoose _id)
    const result = await Train.findOneAndDelete({ id });
    if (!result) {
      return res.status(404).json({ error: 'Train not found' });
    }
    res.json({ message: 'Train deleted successfully', train: result });
  } catch (error) {
    console.error('Error deleting train:', error);
    res.status(500).json({ error: 'Failed to delete train' });
  }
});

/*
 * POST /api/trains/bulk/delete
 * Delete multiple trains
 */
router.post('/bulk/delete', async (req: Request, res: Response) => {
  try {
    const { ids } = req.body;

    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ error: 'Invalid or empty ids array' });
    }

    const result = await Train.deleteMany({ id: { $in: ids } });
    res.json({
      message: 'Trains deleted successfully',
      deletedCount: result.deletedCount,
    });
  } catch (error) {
    console.error('Error bulk deleting trains:', error);
    res.status(500).json({ error: 'Failed to delete trains' });
  }
});

/*
 * DELETE /api/trains
 * Clear all trains (dangerous - requires confirmation)
 */
router.delete('/', async (req: Request, res: Response) => {
  try {
    const { confirm } = req.query;

    if (confirm !== 'true') {
      return res.status(400).json({ error: 'Confirm parameter must be set to "true"' });
    }

    const result = await Train.deleteMany({});
    res.json({
      message: 'All trains deleted successfully',
      deletedCount: result.deletedCount,
    });
  } catch (error) {
    console.error('Error clearing database:', error);
    res.status(500).json({ error: 'Failed to clear database' });
  }
});

export default router;
