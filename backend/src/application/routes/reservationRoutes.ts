import { Router, Request, Response } from 'express';
import reservationController from '../../infraestructure/factories/ReservationFactory';

const router = Router();

router.get('/', (req: Request, res: Response) => reservationController.getAll(req, res));

export default router;
