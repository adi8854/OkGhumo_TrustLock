-- OkGhumo Omnichannel AI Booking Agent - Seed Data
-- Run after schema.sql in Supabase SQL Editor or psql.

-- Clean existing data for repeatable seeding
TRUNCATE TABLE
    escalations,
    messages,
    conversations,
    bookings,
    holds,
    ad_campaigns,
    channel_identities,
    customers,
    slots,
    safety_rules,
    activities,
    operators
RESTART IDENTITY CASCADE;

-- 1. Operators
INSERT INTO operators (name, city, phone) VALUES
    ('Ganga Rapid Adventures, Rishikesh', 'Rishikesh', '+91-98110-11223'),
    ('SkyHigh Bir Paragliding', 'Bir Billing', '+91-98160-44556');

-- 2. Activities (3 per operator)
INSERT INTO activities (operator_id, name, category, base_price, duration_mins) VALUES
    (1, '16km Rafting', 'water_sports', 1200, 150),
    (1, '24km Rafting', 'water_sports', 1800, 210),
    (1, 'Giant Bungee', 'extreme_jump', 3500, 45),
    (2, 'Tandem Paragliding', 'air_sports', 3000, 30),
    (2, 'Cross-Country Paragliding', 'air_sports', 5500, 60),
    (2, 'Bir Camping', 'camping', 1500, 720);

-- 3. Safety Rules
INSERT INTO safety_rules (activity_id, min_age, max_age, min_weight_kg, max_weight_kg, blocked_health_flags, rule_text) VALUES
    (1, 14, 60, 35, 110, ARRAY['heart_condition', 'asthma', 'pregnancy', 'recent_fracture'], 'Age 14-60 yrs, weight 35-110 kg. Not allowed with heart condition, asthma, pregnancy, or recent fracture.'),
    (2, 16, 55, 40, 105, ARRAY['heart_condition', 'asthma', 'pregnancy', 'recent_fracture'], 'Age 16-55 yrs, weight 40-105 kg. Grade 3-4 rapids; strict medical clearance required.'),
    (3, 18, 50, 45, 95, ARRAY['heart_condition', 'asthma', 'pregnancy', 'recent_fracture'], 'Age 18-50 yrs, weight 45-95 kg. Strict harness & medical safety rules apply.'),
    (4, 12, 65, 30, 95, ARRAY['heart_condition', 'asthma', 'pregnancy', 'recent_fracture'], 'Age 12-65 yrs, weight 30-95 kg. Weather-dependent take-off from Billing.'),
    (5, 18, 55, 40, 90, ARRAY['heart_condition', 'asthma', 'pregnancy', 'recent_fracture'], 'Age 18-55 yrs, weight 40-90 kg. High-altitude thermal flight.'),
    (6, 5, 75, 15, 130, ARRAY['heart_condition'], 'All-weather riverside/hillside camp. Basic fitness required.');

-- 4. Slots for the next 7 days
INSERT INTO slots (activity_id, slot_date, start_time, capacity, remaining, status)
SELECT
    a.id,
    (CURRENT_DATE + d.day_offset)::DATE,
    t.slot_time::TIME,
    t.cap,
    t.rem,
    'open'
FROM activities a
CROSS JOIN generate_series(0, 6) AS d(day_offset)
CROSS JOIN (
    VALUES
        ('08:30:00', 12, 8),
        ('11:30:00', 12, 10),
        ('15:00:00', 10, 6)
) AS t(slot_time, cap, rem);

-- 5. Returning Customers with Cross-Channel Identities
INSERT INTO customers (full_name, notes) VALUES
    ('Aarav Sharma', 'Frequent adventure traveler from Delhi. Prefers morning slots.'),
    ('Priya Nair', 'Solo traveler, loves photography and air sports.'),
    ('Rohan Verma', 'Corporate group organizer (usually 6-10 people).');

INSERT INTO channel_identities (customer_id, channel, handle_or_phone) VALUES
    (1, 'whatsapp', '+919876543210'),
    (1, 'instagram', '@aarav_travels'),
    (2, 'whatsapp', '+919820011223'),
    (2, 'instagram', '@priya.nair.lens'),
    (3, 'whatsapp', '+919911223344'),
    (3, 'instagram', '@rohan_v_squad');

-- 6. Ad Campaigns (Meta Click-to-WhatsApp / IG)
INSERT INTO ad_campaigns (operator_id, ctwa_clid, campaign_name, offer_text, target_activity_id) VALUES
    (1, 'ctwa_ganga_rafting_20', 'Rishikesh Monsoon Rapids 20% Off', 'Flat 20% off on 16km Ganga Rafting morning batches!', 1),
    (1, 'ctwa_bungee_thrill', 'Jump Rishikesh Giant Bungee', 'Book Giant Bungee & get free GoPro video reel!', 3),
    (2, 'ctwa_bir_tandem_sunset', 'Bir Billing Sunset Tandem', 'Fly at 8000 ft in Bir Billing — free pickup from landing site!', 4);
