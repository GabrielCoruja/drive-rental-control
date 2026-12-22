import { Request, Response } from 'express';
import ChangeNotifier from '../stream/ChangeNotifier';

const HEARTBEAT_MS = 25000;

/**
 * Aviso em tempo real para as telas abertas (Server-Sent Events).
 * Diz só que algo mudou, sem dados: a tela busca de novo o que precisa.
 */
class StreamController {
  constructor(private changes: ChangeNotifier) { }

  open(req: Request, res: Response): void {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    });
    res.write('retry: 3000\n\n');

    const unsubscribe = this.changes.subscribe(() => { res.write('data: changed\n\n'); });
    const heartbeat = setInterval(() => { res.write(': ping\n\n'); }, HEARTBEAT_MS);
    req.on('close', () => { clearInterval(heartbeat); unsubscribe(); });
  }
}

export default StreamController;
