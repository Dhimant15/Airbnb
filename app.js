require("dotenv").config(); 
 
const express = require("express");
const adminRoutes = require("./routes/admin");
const mongoose = require("mongoose");
const path = require("path");
const methodOverride = require("method-override");
const multer = require("multer");
const { storage } = require("./cloudConfig");
const upload = multer({ storage });
const session = require("express-session");
const bcrypt = require("bcrypt");
const flash = require("connect-flash");

const Listing = require("./models/listing");
const User = require("./models/user");
const { isLoggedIn, isOwner } = require("./middleware");
const Review = require("./models/review");
const Booking = require("./models/booking");
const Razorpay = require("razorpay");

const razorpay = new Razorpay({
    key_id: "rzp_test_Sd41AeVtrBvdpJ",
    key_secret: "xArP2Hw2bYrjgavVoK5Fkaxb",
});

const app = express();

// =======================
// 🔧 MIDDLEWARE
// =======================

app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(methodOverride("_method"));
app.use(express.static("public"));


app.use(session({
    secret: "mysupersecret",
    resave: false,
    saveUninitialized: false,
}));

app.use(flash());



app.use((req, res, next) => {
    res.locals.currentUser = req.session.user;
    res.locals.success = req.flash("success");
    res.locals.error = req.flash("error");
    next();
});

app.use("/admin", adminRoutes);

// =======================
// 🎨 VIEW ENGINE
// =======================

app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

// =======================
// 🗄️ DATABASE
// =======================

mongoose.connect(process.env.MONGO_URL)
  .then(() => console.log("MongoDB Connected"))
  .catch(err => console.log(err));

// =======================
// 🏠 HOME
// =======================

app.get("/", (req, res) => {
    res.redirect("/listings");
});

// =======================
// 🔐 AUTH ROUTES
// =======================

// Signup
app.get("/signup", (req, res) => {
    res.render("signup");
});

// Handle signup
app.post("/signup", async (req, res) => {
    try {
        const { username, email, password } = req.body;

        // check user exists
        const existingUser = await User.findOne({ username });
        if (existingUser) {
            req.flash("error", "User already exists!");
            return res.redirect("/signup");
        }

        // ✅ hash password
        const hashedPassword = await bcrypt.hash(password, 10);

        const newUser = new User({
            username,
            email,
            password: hashedPassword
        });

        await newUser.save();

        // ✅ login after signup
        req.session.user = {
            _id: newUser._id,
            username: newUser.username,
            isAdmin: newUser.isAdmin
        };

        req.flash("success", "Account created successfully!");
        res.redirect("/listings");

    } catch (err) {
        console.log(err);
        req.flash("error", "Something went wrong");
        res.redirect("/signup");
    }
});

// Login
app.get("/login", (req, res) => {
    res.render("login");
});

// Handle login
app.post("/login", async (req, res) => {
    try {
        const { username, password } = req.body;

        const user = await User.findOne({ username });

        if (!user) {
            req.flash("error", "User not found");
            return res.redirect("/login");
        }

        const valid = await bcrypt.compare(password, user.password);

        if (!valid) {
            req.flash("error", "Wrong password");
            return res.redirect("/login");
        }

        req.session.user = {
            _id: user._id,
            username: user.username,
            isAdmin: user.isAdmin
        };

        req.flash("success", "Welcome back!");

        // 🔥 redirect logic
        let redirectUrl = req.session.redirectUrl || "/listings";
        delete req.session.redirectUrl;

        res.redirect(redirectUrl);

    } catch (err) {
        console.log(err);
        req.flash("error", "Login failed");
        res.redirect("/login");
    }
});

// Logout
app.get("/logout", (req, res) => {
    req.session.destroy((err) => {
        if (err) {
            return res.send("Error logging out");
        }
        res.redirect("/listings");
    });
});

app.get("/profile", isLoggedIn, async (req, res) => {
    const userId = req.session.user._id;

    const user = await User.findById(userId);

    const bookings = await Booking.find({ user: userId });

    res.render("users/profile", {
        user,
        bookingsCount: bookings.length
    });
});

// =======================
// 🏠 LISTING ROUTES
// =======================

// All listings
app.get("/listings", async (req, res) => {
    let listings = await Listing.find({});
    res.render("listings", { listings });
});

app.get("/listings/search", async (req, res) => {
    const { location, price } = req.query;

    let filter = {};

    // 🔍 City OR Country search
    if (location) {
        filter.$or = [
            { location: { $regex: location, $options: "i" } },
            { country: { $regex: location, $options: "i" } }
        ];
    }

    // 💰 Price filter
    if (price) {
        filter.price = { $lte: price };
    }

    const listings = await Listing.find(filter);

    res.render("listings", { listings });
});

// New form
app.get("/listings/new", isLoggedIn, (req, res) => {
    res.render("new");
});


// Create listing (with image)
app.post("/listings", isLoggedIn, upload.single("listing[image]"), async (req, res) => {

    const newListing = new Listing(req.body.listing);
    newListing.owner = req.session.user._id;

    if (req.file) {
        newListing.image = {
            url: req.file.path,
            filename: req.file.filename,
        };
    }

    await newListing.save();

    req.flash("success", "New listing created!");
    res.redirect("/listings");
});

// Show listing
app.get("/listings/:id", async (req, res) => {
    let { id } = req.params;
    let listing = await Listing.findById(id).populate("owner").populate({ path: "reviews", populate: { path: "author" } });
    res.render("show", { listing, currentUser: req.session.user });
});

// =======================
// 📅 BOOKING ROUTES
// =======================

app.get("/bookings", isLoggedIn, async (req, res) => {

    console.log("SESSION USER:", req.session.user);
    try {

        const userId = req.session.user._id;

        const userBookings = await Booking.find({ user: userId })
            .populate("listing")
            .populate("user");

        console.log("USER BOOKINGS:", userBookings);

        res.render("bookings/index", { bookings: userBookings });

    } catch (err) {
        console.log(err);
        req.flash("error", "Cannot load bookings");
        res.redirect("/listings");
    }
});


app.delete("/bookings/:id", isLoggedIn, async (req, res) => {
    await Booking.findByIdAndDelete(req.params.id);
    req.flash("success", "Booking cancelled!");
    res.redirect("/bookings");
});

app.post("/create-order", async (req, res) => {
    try {
        const { amount } = req.body;

        if (!amount) {
            return res.status(400).json({ error: "Amount missing" });
        }

        const order = await razorpay.orders.create({
            amount: amount * 100,
            currency: "INR",
            receipt: "order_" + Date.now(),
        });

        res.json(order);

    } catch (err) {
        console.log(err);
        res.status(500).send("Order creation failed");
    }
});

// Show booking form
app.post("/listings/:id/book", isLoggedIn, async (req, res) => {

    // 🔥 YAHI ADD KARNA HAI (TOP PE)
    const { checkIn, checkOut } = req.body;

    const today = new Date();
    today.setHours(0,0,0,0);

    // ❌ past date block
    if (new Date(checkIn) < today) {
        req.flash("error", "Check-in cannot be in past");
        return res.redirect("back");
    }

    // ❌ invalid checkout
    if (new Date(checkOut) <= new Date(checkIn)) {
        req.flash("error", "Invalid checkout date");
        return res.redirect("back");
    }

    // 👇 baaki tumhara existing code
    const booking = new Booking({
        listing: req.params.id,
        user: req.session.user._id,
        checkIn,
        checkOut,
        guests: req.body.guests,
        totalPrice: req.body.totalPrice
    });

    await booking.save();

    req.flash("success", "Booking successful!");
    res.redirect("/bookings");
});

app.get("/listings/:id/book", isLoggedIn, async (req, res) => {
    const listing = await Listing.findById(req.params.id);
    res.render("bookings/new", { listing });
});

// ADD REVIEW
app.post("/listings/:id/reviews", isLoggedIn, async (req, res) => {
    let listing = await Listing.findById(req.params.id);

    let newReview = new Review(req.body.review);
    newReview.author = req.session.user._id;

    await newReview.save();

    if (!listing.reviews) {
        listing.reviews = [];
    }

    listing.reviews.push(newReview._id);
    await listing.save();

    req.flash("success", "Review added!");
    res.redirect(`/listings/${listing._id}`);
});

app.delete("/listings/:id/reviews/:reviewId", isLoggedIn, async (req, res) => {
    let { id, reviewId } = req.params;

    let review = await Review.findById(reviewId);

    // 🔒 Only owner can delete
    if (!review.author.equals(req.session.user._id)) {
        req.flash("error", "Not authorized!");
        return res.redirect(`/listings/${id}`);
    }

    await Listing.findByIdAndUpdate(id, {
        $pull: { reviews: reviewId }
    });

    await Review.findByIdAndDelete(reviewId);

    req.flash("success", "Review deleted!");
    res.redirect(`/listings/${id}`);
});

// Edit form
app.get("/listings/:id/edit", isLoggedIn, isOwner, async (req, res) => {
    let { id } = req.params;
    let listing = await Listing.findById(id);
    res.render("edit", { listing });
});

// Update listing
app.put("/listings/:id", upload.single("image"), async (req, res) => {
    try {
        let { id } = req.params;

        let listing = await Listing.findById(id);

        // Update text fields
        listing.title = req.body.title;
        listing.description = req.body.description;
        listing.price = req.body.price;
        listing.location = req.body.location;
        listing.country = req.body.country;

        // Update image ONLY if new uploaded
        if (req.file) {
            listing.image = {
                url: req.file.path,
                filename: req.file.filename
            };
        }

        await listing.save();

        res.redirect(`/listings/${id}`);

    } catch (err) {
        console.log(err);
        res.send("Error updating listing");
    }
});

// Delete listing
app.delete("/listings/:id", isLoggedIn, isOwner, async (req, res) => {
    let { id } = req.params;
    await Listing.findByIdAndDelete(id);

    req.flash("success", "Listing deleted!");
    res.redirect("/listings");
});

// =======================
// 🚀 SERVER
// =======================

app.listen(3000, () => {
    console.log("Server running on port 3000");
});