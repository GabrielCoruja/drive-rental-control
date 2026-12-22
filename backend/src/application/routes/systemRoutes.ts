import { Router, Request, Response } from 'express';
import StreamController from '../../infraestructure/controllers/StreamController';
import messenger from '../../infraestructure/factories/MessengerFactory';
import { changes } from '../../infraestructure/factories/shared';

const router = Router();
const streamController = new StreamController(changes);

router.get('/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', messaging: messenger.online ? 'online' : 'offline' });
});
router.get('/stream', (req: Request, res: Response) => streamController.open(req, res));

export default router;
