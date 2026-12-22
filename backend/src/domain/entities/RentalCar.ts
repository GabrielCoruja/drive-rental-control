interface RentalCar {
  id: number;
  licensePlateId: string;
  carName: string;
  driverId: number;
  driverName: string;
  startDate: Date;
  endDate: Date | null;
  distanceKm: number | null;
  description: string;
}

export default RentalCar;
