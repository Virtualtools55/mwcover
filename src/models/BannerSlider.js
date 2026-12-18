import mongoose from "mongoose";

const BannerSliderSchema = new mongoose.Schema(
  {
    title: { type: String, trim: true, default: "" },
    imageUrl: { type: String, required: true, trim: true },
    fileId: { type: String, trim: true, default: "" },
    mobileImageUrl: { type: String, trim: true, default: "" },
    mobileFileId: { type: String, trim: true, default: "" },
    redirectUrl: { type: String, trim: true, default: "/collections" },
    order: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  {
    timestamps: true,
    collection: "bannerslider",
  }
);

export default mongoose.models.BannerSlider ||
  mongoose.model("BannerSlider", BannerSliderSchema);