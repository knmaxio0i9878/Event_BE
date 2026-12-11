const authService = require('../services/authService')

async function register(req, res, next) {
  try {
    const result = await authService.registerUser(req.body)
    return res.status(201).json(result)
  } catch (err) {
    return next(err)
  }
}

async function login(req, res, next) {
  try {
    const result = await authService.loginUser(req.body)
    return res.status(200).json(result)
  } catch (err) {
    return next(err)
  }
}

module.exports = {
  register,
  login,
}
