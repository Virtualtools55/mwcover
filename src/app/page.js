import HomePageProducts from "./components/HomePageProducts/HomePageProducts";
import HomeBannerSlider from "./components/HomeBannerSlider/HomeBannerSlider";
import ProductSearchBar from "./components/ProductSearchBar/ProductSearchBar";

export default function Home() {
  return (
    <>
    <ProductSearchBar/>
      <HomeBannerSlider />
      <HomePageProducts />
    </>
  );
}