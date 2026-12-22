-- MySQL 8.0.16+ / InnoDB. All wall-clock dates use Asia/Kolkata.
CREATE TABLE users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  role ENUM('driver','owner','admin') NOT NULL,
  name VARCHAR(70) NOT NULL, email VARCHAR(160) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE vehicles (
  id INT AUTO_INCREMENT PRIMARY KEY,
  driver_id INT NOT NULL,
  plate VARCHAR(16) NOT NULL,
  UNIQUE(driver_id,plate),
  FOREIGN KEY(driver_id) REFERENCES users(id)
);
CREATE TABLE places (
  id INT AUTO_INCREMENT PRIMARY KEY,
  owner_id INT NOT NULL,
  name VARCHAR(80) NOT NULL,
  space_type ENUM('private_home','private_garage','gym_fitness','business_visitor','campus','community_venue') NOT NULL DEFAULT 'private_home',
  address VARCHAR(180) NOT NULL,
  lat DECIMAL(9,6) NOT NULL CHECK(lat BETWEEN -90 AND 90),
  lng DECIMAL(9,6) NOT NULL CHECK(lng BETWEEN -180 AND 180),
  hourly_rate INT NOT NULL CHECK(hourly_rate BETWEEN 1 AND 10000),
  opens TINYINT NOT NULL CHECK(opens BETWEEN 0 AND 23),
  closes TINYINT NOT NULL CHECK(closes BETWEEN 1 AND 24),
  CHECK(opens<closes),
  listed BOOLEAN NOT NULL DEFAULT TRUE,
  moderation ENUM('pending','approved','paused') NOT NULL DEFAULT 'pending',
  FOREIGN KEY(owner_id) REFERENCES users(id),
  INDEX discovery(moderation,listed,lat,lng)
);
CREATE TABLE slots (
  id INT AUTO_INCREMENT PRIMARY KEY, place_id INT NOT NULL,
  label VARCHAR(8) NOT NULL, enabled BOOLEAN NOT NULL DEFAULT TRUE,
  FOREIGN KEY(place_id) REFERENCES places(id), UNIQUE(place_id,label)
);
CREATE TABLE amenities (
  id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(40) NOT NULL UNIQUE
);
CREATE TABLE place_amenities (
  place_id INT NOT NULL, amenity_id INT NOT NULL, PRIMARY KEY(place_id,amenity_id),
  FOREIGN KEY(place_id) REFERENCES places(id), FOREIGN KEY(amenity_id) REFERENCES amenities(id)
);
CREATE TABLE bookings (
  id INT AUTO_INCREMENT PRIMARY KEY,
  vehicle_id INT NOT NULL, slot_id INT NOT NULL,
  starts DATETIME NOT NULL, ends DATETIME NOT NULL, CHECK(ends>starts),
  status ENUM('reserved','parked','completed','cancelled') NOT NULL DEFAULT 'reserved',
  booked_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  arrived_at DATETIME, left_at DATETIME,
  CHECK(left_at IS NULL OR (arrived_at IS NOT NULL AND left_at>=arrived_at)),
  FOREIGN KEY(vehicle_id) REFERENCES vehicles(id), FOREIGN KEY(slot_id) REFERENCES slots(id),
  INDEX bay_time(slot_id,status,starts,ends), INDEX vehicle_time(vehicle_id,status,starts,ends),
  INDEX expiry(status,ends)
);
CREATE TABLE payments (
  booking_id INT PRIMARY KEY, amount INT NOT NULL CHECK(amount>0),
  method ENUM('UPI','Card','Wallet') NOT NULL, state ENUM('paid','refunded') NOT NULL DEFAULT 'paid',
  paid_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, refunded_at DATETIME,
  FOREIGN KEY(booking_id) REFERENCES bookings(id)
);
CREATE TABLE reviews (
  booking_id INT PRIMARY KEY, stars TINYINT NOT NULL CHECK(stars BETWEEN 1 AND 5),
  comment VARCHAR(350) NOT NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(booking_id) REFERENCES bookings(id)
);
CREATE TABLE complaints (
  id INT AUTO_INCREMENT PRIMARY KEY, booking_id INT NOT NULL UNIQUE,
  message VARCHAR(500) NOT NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  response VARCHAR(500), resolved_at DATETIME, resolved_by INT,
  FOREIGN KEY(booking_id) REFERENCES bookings(id), FOREIGN KEY(resolved_by) REFERENCES users(id)
);
CREATE TABLE favorites (
  driver_id INT NOT NULL, place_id INT NOT NULL, PRIMARY KEY(driver_id,place_id),
  FOREIGN KEY(driver_id) REFERENCES users(id), FOREIGN KEY(place_id) REFERENCES places(id)
);
CREATE TABLE booking_events (
  id INT AUTO_INCREMENT PRIMARY KEY, booking_id INT NOT NULL,
  previous_status VARCHAR(16), new_status VARCHAR(16) NOT NULL,
  changed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(booking_id) REFERENCES bookings(id)
);
