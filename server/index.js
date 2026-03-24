import express from 'express';
import cors from 'cors';
import pkg from 'pg';
import bcrypt from 'bcrypt';
import dotenv from 'dotenv';

dotenv.config();
const { Pool } = pkg;
const app = express();

app.use(express.json());
app.use(cors());

// --- CONFIGURATION PARA SA LOCAL PGADMIN ---
// Siguraduhin na ang mga variable na ito ay nasa iyong .env file
const pool = new Pool({
  user: process.env.DB_USER || 'postgres',          // Default user ng Postgres
  host: process.env.DB_HOST || 'localhost',         // Dahil local lang muna
  database: process.env.DB_DATABASE || 'your_db_name', // Pangalan ng database sa pgAdmin
  password: process.env.DB_PASSWORD || 'your_password', // Password mo sa pgAdmin
  port: process.env.DB_PORT || 5432,                // Default port ng Postgres
});

// Test connection sa database pag-start ng server
pool.connect((err) => {
  if (err) {
    console.error('Database connection error:', err.stack);
  } else {
    console.log('Connected to Local PostgreSQL successfully');
  }
});

const PORT = process.env.PORT || 5000;

// LOGIN & AUTO-SAVE LOGIC
app.post('/api/login', async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ success: false, message: "Email and password are required" });
  }

  try {
    // 1. Check kung existing na ang email sa local pgAdmin
    const result = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
    let user = result.rows[0];

    if (!user) {
      // 2. AUTO-REGISTER: Kung wala pa sa database, i-save agad
      console.log(`New user detected: ${email}. Saving to database...`);
      
      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash(password, salt);

      const newUser = await pool.query(
        'INSERT INTO users (email, password) VALUES ($1, $2) RETURNING id, email',
        [email, hashedPassword]
      );
      
      user = newUser.rows[0];
      
      return res.json({ 
        success: true, 
        message: "Account automatically created and saved!",
        user: { id: user.id, email: user.email } 
      });
    }

    // 3. LOGIN: Kung existing na, i-verify ang password
    const isMatch = await bcrypt.compare(password, user.password);
    
    if (!isMatch) {
      return res.status(401).json({ success: false, message: "Incorrect password for this email." });
    }

    res.json({ 
      success: true, 
      message: "Login successful!",
      user: { id: user.id, email: user.email } 
    });

  } catch (err) {
    // Lalabas ang totoong error sa VS Code Terminal mo
    console.error("DETAILED ERROR:", err.message);
    res.status(500).json({ success: false, message: "Server Error: Check your database connection." });
  }
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});