import * as cors from 'cors';
import * as express from 'express';
import helmet from 'helmet';
import carRoutes from './routes/carRoutes';
import driverRoutes from './routes/driverRoutes';
import rentalCarRoutes from './routes/rentalCarRoutes';
import reservationRoutes from './routes/reservationRoutes';
import systemRoutes from './routes/systemRoutes';
import ErrorHandler from './middlewares/ErrorHandler';

const app = express();

app.use(helmet());
app.use(cors({ origin: process.env.WEB_ORIGIN?.split(',') ?? '*' }));
app.use(express.json());

app.use('/', systemRoutes);
app.use('/cars', carRoutes);
app.use('/drivers', driverRoutes);
app.use('/rentals', rentalCarRoutes);
app.use('/reservations', reservationRoutes);
app.use((_req: express.Request, res: express.Response) => {
  res.status(404).json({ message: 'Route Not Found' });
});

app.use(ErrorHandler.handleError);

export default app;
