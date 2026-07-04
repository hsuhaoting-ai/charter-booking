const path = require('path');
const fs = require('fs');
const low = require('lowdb');
const FileSync = require('lowdb/adapters/FileSync');
const bcrypt = require('bcryptjs');
const { nanoid } = require('nanoid');

const dataDir = path.join(__dirname, 'data');
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

const file = path.join(dataDir, 'db.json');
const adapter = new FileSync(file);
const db = low(adapter);

db.defaults({
  users: [],
  carTypes: [],
  routes: [],
  drivers: [],
  driverApplications: [],
  promoCodes: [],
  orders: [],
  reviews: [],
  otps: [],
}).write();

function seedIfEmpty() {
  if (db.get('carTypes').size().value() === 0) {
    db.get('carTypes').push(
      { id: 'sedan', name: '5人座轎車', maxPassengers: 4, hourlyRate: 800, baseFare: 300, perKmRate: 22 },
      { id: 'suv', name: '5人座休旅車', maxPassengers: 4, hourlyRate: 1000, baseFare: 380, perKmRate: 26 },
      { id: 'van', name: '9人座箱型車', maxPassengers: 8, hourlyRate: 1300, baseFare: 500, perKmRate: 32 }
    ).write();
  }

  if (db.get('routes').size().value() === 0) {
    const raw = [
      ['台北車站', '桃園機場', 45],
      ['台北市', '松山機場', 12],
      ['台北市', '台中市', 165],
      ['台北市', '新竹市', 90],
      ['台北市', '宜蘭縣', 70],
      ['台中市', '南投縣', 35],
      ['台中市', '高鐵台中站', 20],
      ['高鐵台中站', '日月潭', 55],
      ['台中市', '台中機場', 25],
      ['高雄市', '小港機場', 10],
      ['高雄市', '台南市', 45],
      ['台南市', '高鐵台南站', 15],
      ['桃園機場', '台北市', 45],
      ['桃園機場', '桃園市', 20],
    ];
    db.get('routes').push(...raw.map(([origin, destination, distanceKm]) => ({ id: nanoid(8), origin, destination, distanceKm }))).write();
  }

  if (db.get('users').size().value() === 0) {
    db.get('users').push({
      id: nanoid(10),
      name: '管理員',
      email: 'hsuhaoting@gmail.com',
      phone: '0900000000',
      passwordHash: bcrypt.hashSync('admin123', 10),
      role: 'admin',
      referralCode: null,
      emailVerified: true,
      verifyToken: null,
      createdAt: new Date().toISOString(),
    }).write();
  }

  if (db.get('drivers').size().value() === 0) {
    const driverUser = {
      id: nanoid(10),
      name: '陳大文',
      email: 'driver1@example.com',
      phone: '0911111111',
      passwordHash: bcrypt.hashSync('driver123', 10),
      role: 'driver',
      referralCode: null,
      emailVerified: true,
      verifyToken: null,
      createdAt: new Date().toISOString(),
    };
    db.get('users').push(driverUser).write();

    db.get('drivers').push(
      { id: nanoid(10), userId: driverUser.id, name: '陳大文', phone: '0911111111', carType: 'sedan', carModel: 'Toyota Camry', plateNumber: 'ABC-1234', serviceArea: '台北市', status: 'active', rating: 4.9 },
      { id: nanoid(10), userId: null, name: '林小華', phone: '0922222222', carType: 'suv', carModel: 'Honda CR-V', plateNumber: 'BCD-5678', serviceArea: '台中市', status: 'active', rating: 4.8 },
      { id: nanoid(10), userId: null, name: '王志明', phone: '0933333333', carType: 'van', carModel: 'Toyota Alphard', plateNumber: 'CDE-9012', serviceArea: '高雄市', status: 'active', rating: 5.0 }
    ).write();
  }

  if (db.get('promoCodes').size().value() === 0) {
    db.get('promoCodes').push(
      { id: nanoid(10), code: 'WELCOME100', type: 'fixed', value: 100, active: true, expiresAt: null, usageLimit: null, usedCount: 0 },
      { id: nanoid(10), code: 'SAVE10', type: 'percent', value: 10, active: true, expiresAt: null, usageLimit: null, usedCount: 0 }
    ).write();
  }
}

seedIfEmpty();

module.exports = db;
