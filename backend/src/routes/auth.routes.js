const { Router } = require("express");
const router = Router();

const DEMO_USERS = {
  "admin@omnifix.latam": { password: "AdminPassword123!", rol: "ADMIN", nombre: "Administrador General" },
  "tecnico@omnifix.latam": { password: "TecnicoPassword123!", rol: "TECNICO", nombre: "Carlos Mendoza" },
  "recepcion@omnifix.latam": { password: "RecepPassword123!", rol: "RECEPCIONISTA", nombre: "Laura Gómez" },
  "flotas@corporativo-b2b.com": { password: "B2BPassword123!", rol: "CLIENTE_B2B", nombre: "Grupo Logístico" }
};

router.post("/login", (req, res) => {
  const { email, password } = req.body;
  const user = DEMO_USERS[(email || "").trim().toLowerCase()];
  if (!user || user.password !== password) {
    return res.status(401).json({ success: false, message: "Credenciales incorrectas" });
  }
  return res.status(200).json({
    success: true,
    token: "jwt-omnifix-sprint1-2026",
    user: { email: email.trim().toLowerCase(), nombre: user.nombre, rol: user.rol }
  });
});

module.exports = router;