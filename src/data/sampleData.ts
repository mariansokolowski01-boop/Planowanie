import type { ProductionOrder } from '../types/schedule';
import { parseDateCell } from '../utils/dateUtils';

interface RawDemoRow {
  client: string;
  description: string;
  orderNo: string;
  start: string;
  end: string;
  shipping: string;
}

const RAW_DEMO_ROWS: RawDemoRow[] = [
  {
    client: 'Scale AQ - Aqualine',
    description: 'Corner Bracket - CAS Project',
    orderNo: '120/26 cz.1',
    start: '21.05.2026',
    end: '10.07.2026',
    shipping: '23.07.2026',
  },
  {
    client: 'Liftra',
    description: 'Konstrukcje VD17426 - fundamenty wind (14 poz.)',
    orderNo: '202/26',
    start: '26.08.2026',
    end: '30.09.2026',
    shipping: '15.10.2026',
  },
  {
    client: 'Pontech',
    description: 'Rescue ladders 10+12 - Marina Wieltsee',
    orderNo: '229/26',
    start: '08.09.2026',
    end: '13.10.2026',
    shipping: '16.10.2026',
  },
  {
    client: 'Wojciech Borejza',
    description: 'Furtka stalowa ocynkowana',
    orderNo: '232/26',
    start: '08.09.2026',
    end: '06.10.2026',
    shipping: '09.10.2026',
  },
  {
    client: 'Seasight Solutions A/S',
    description: 'Konstrukcje: 26-7931-40P (43,5t / 8 poz.)',
    orderNo: '233/26 cz.1',
    start: '16.09.2026',
    end: '06.10.2026',
    shipping: '12.10.2026',
  },
  {
    client: 'Scale AQ',
    description: 'Repair brackets 10+5+10; chain pipes 28+',
    orderNo: '255/26',
    start: '02.10.2026',
    end: '04.11.2026',
    shipping: '10.11.2026',
  },
  {
    client: 'Svenskinfrateknik AB',
    description: 'Portale 7 szt., HDG',
    orderNo: '259/26',
    start: '07.10.2026',
    end: '01.12.2026',
    shipping: '04.12.2026',
  },
  {
    client: 'Svenskinfrateknik AB',
    description: 'Portale 2 szt., HDG',
    orderNo: '261/26',
    start: '09.10.2026',
    end: '01.12.2026',
    shipping: '04.12.2026',
  },
  {
    client: 'Svenskinfrateknik AB',
    description: 'Portale 4 szt., HDG',
    orderNo: '266/26',
    start: '09.10.2026',
    end: '01.12.2026',
    shipping: '04.12.2026',
  },
  {
    client: 'Pontech',
    description: "Poleguide'y - Flensburg",
    orderNo: '276/26',
    start: '24.11.2026',
    end: '17.12.2026',
    shipping: '21.12.2026',
  },
  {
    client: 'Scale AQ - Steinsvik',
    description: 'Project Sterling 2026 - safety railings',
    orderNo: '281/26',
    start: '06.11.2026',
    end: '18.11.2026',
    shipping: '23.11.2026',
  },
  {
    client: 'Scale AQ',
    description: '80 safety rodów, 32 wciągarki i 12 kotwi',
    orderNo: '282/26',
    start: '18.11.2026',
    end: '02.12.2026',
    shipping: '07.12.2026',
  },
  {
    client: 'Pontech Sweden',
    description: 'Poleguides inside 6+2 pcs.; poleguide 10m',
    orderNo: '285/26',
    start: '30.11.2026',
    end: '21.12.2026',
    shipping: '28.12.2026',
  },
  {
    client: 'Svenskinfrateknik AB',
    description: 'Portale 5 szt., HDG — przełom roku 2026/2027',
    orderNo: '286/26',
    start: '17.11.2026',
    end: '04.01.2027',
    shipping: '08.01.2027',
  },
  {
    client: 'Scale AQ',
    description: 'Winch bracket FR560 - Gen. 2 - 120+50 pcs.',
    orderNo: '287/26',
    start: '19.11.2026',
    end: '09.12.2026',
    shipping: '14.12.2026',
  },
  {
    client: 'Scale AQ',
    description: 'Top flange for water intake tunnel of Pump Module',
    orderNo: '288/26',
    start: '19.11.2026',
    end: '09.12.2026',
    shipping: '14.12.2026',
  },
  {
    client: 'Svenskinfrateknik AB',
    description: 'Portale 10 szt., HDG — realizacja na początek 2027',
    orderNo: '292/26',
    start: '30.11.2026',
    end: '04.01.2027',
    shipping: '08.01.2027',
  },
  {
    client: 'Liftra',
    description: 'Elementy VD18192, 11 poz. / 132 szt.',
    orderNo: '298/26',
    start: '25.11.2026',
    end: '15.12.2026',
    shipping: '17.12.2026',
  },
  {
    client: 'Scale AQ',
    description: 'Winch bracket FR560 - Gen. 2 - 172 pcs.',
    orderNo: '300/26',
    start: '30.11.2026',
    end: '28.12.2026',
    shipping: '04.01.2027',
  },
  {
    client: 'Pontech',
    description: 'Nowe zlecenie oczekujące na wyznaczenie terminu zakończenia',
    orderNo: '301/26',
    start: '30.11.2026',
    end: '',
    shipping: '15.01.2027',
  },
];

export const DEFAULT_DEMO_SHEET_URL =
  'https://docs.google.com/spreadsheets/d/1f2-asu4IPQRaHsTB0vTff14_i2pHWK8Z/edit?gid=2039171628#gid=2039171628';

export function getSampleOrders(): ProductionOrder[] {
  return RAW_DEMO_ROWS.map((row) => ({
    orderNo: row.orderNo,
    client: row.client,
    description: row.description,
    startDate: parseDateCell(row.start, 'first'),
    rawStartDate: row.start,
    endDate: parseDateCell(row.end, 'last'),
    rawEndDate: row.end,
    status: 'produkcja',
    shippingDate: parseDateCell(row.shipping, 'last'),
    rawShippingDate: row.shipping,
    sourceLabel: 'demo',
  }));
}
