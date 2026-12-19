import Navbar from "@/components/landing/Navbar";
import Hero from "@/components/landing/Hero";
import FlowSection from "@/components/landing/FlowSection";
import RolesSection from "@/components/landing/RolesSection";
import SecuritySection from "@/components/landing/SecuritySection";
import Footer from "@/components/landing/Footer";
import SmoothScroll from "@/components/SmoothScroll";

export default function HomePage() {
  return (
    <SmoothScroll>
      <Navbar />
      <main>
        <Hero />
        <FlowSection />
        <RolesSection />
        <SecuritySection />
      </main>
      <Footer />
    </SmoothScroll>
  );
}
