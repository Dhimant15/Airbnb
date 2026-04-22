const express = require("express");
const router = express.Router();
const Listing = require("../models/listing");
const Booking = require("../models/booking");

const { isAdmin } = require("../middleware/isAdmin");
const User = require("../models/User");

router.get("/dashboard", isAdmin, async (req, res) => {
  const users = await User.find({});
  const listings = await Listing.find({});
  const bookings = await Booking.find({});

  // 💰 Revenue calculation
  let totalRevenue = 0;
  bookings.forEach(b => {
    totalRevenue += b.totalPrice;
  });

  res.render("admin/dashboard", {
    users,
    listingsCount: listings.length,
    bookingsCount: bookings.length,
    totalRevenue,
    currentUser: req.session.user
  });
});

router.get("/users", isAdmin, async (req, res) => {
  const users = await User.find({});
  res.render("admin/users", { users });
});

router.get("/listings", isAdmin, async (req, res) => {
  const listings = await Listing.find({});
  res.render("admin/listings", { listings });
});

router.delete("/listings/:id", isAdmin, async (req, res) => {
  try {
    await Listing.findByIdAndDelete(req.params.id);

    req.flash("success", "Listing deleted!");
    res.redirect("/admin/listings");

  } catch (err) {
    console.log(err);
    req.flash("error", "Error deleting listing");
    res.redirect("/admin/listings");
  }
});

router.get("/bookings", isAdmin, async (req, res) => {
  const bookings = await Booking.find({})
    .populate("user")
    .populate("listing");

  res.render("admin/bookings", {
    bookings,
    currentUser: req.session.user
  });
});

router.delete("/bookings/:id", isAdmin, async (req, res) => {
  try {
    await Booking.findByIdAndDelete(req.params.id);

    req.flash("success", "Booking cancelled!");
    res.redirect("/admin/bookings");

  } catch (err) {
    console.log(err);
    req.flash("error", "Error cancelling booking");
    res.redirect("/admin/bookings");
  }
});

router.delete("/users/:id", isAdmin, async (req, res) => {
  try {
    const { id } = req.params;

    if (req.session.user._id == id) {
      req.flash("error", "You cannot delete yourself!");
      return res.redirect("/admin/dashboard");
    }

    await User.findByIdAndDelete(id);

    req.flash("success", "User deleted successfully!");
    res.redirect("/admin/dashboard");
  } catch (err) {
    console.log(err);
    req.flash("error", "Failed to delete user");
    res.redirect("/admin/dashboard");
  }
});

module.exports = router;