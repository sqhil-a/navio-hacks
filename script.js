const prefersReducedMotion = window.matchMedia(
  "(prefers-reduced-motion: reduce)",
).matches;

const cursorGlow = document.querySelector(".cursor-glow");
const scrollProgress = document.querySelector(".scroll-progress");
const page = document.body.dataset.page;
const config = window.NAVIO_HACKS_CONFIG || {};
const tableName = config.submissionsTable || "hackathon_submissions";
const hasSupabaseConfig =
  Boolean(config.supabaseUrl) &&
  Boolean(config.supabaseAnonKey) &&
  !config.supabaseUrl.includes("YOUR_PROJECT_REF") &&
  !config.supabaseAnonKey.includes("YOUR_SUPABASE_ANON_KEY");

const supabaseClient =
  hasSupabaseConfig && window.supabase
    ? window.supabase.createClient(config.supabaseUrl, config.supabaseAnonKey, {
        auth: {
          autoRefreshToken: true,
          detectSessionInUrl: true,
          persistSession: true,
        },
      })
    : null;

function dashboardUrl() {
  return `${window.location.origin}/dashboard/`;
}

function setStatus(element, message, tone = "") {
  if (!element) return;
  element.textContent = message;
  element.classList.toggle("success", tone === "success");
  element.classList.toggle("error", tone === "error");
}

function getDisplayName(user) {
  return (
    user?.user_metadata?.full_name ||
    user?.user_metadata?.name ||
    user?.email?.split("@")[0] ||
    "Participant"
  );
}

function normalizeUrl(value) {
  const withProtocol = value.includes("://") ? value : `https://${value}`;
  const parsed = new URL(withProtocol);

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("Project URL must start with http or https.");
  }

  return parsed.href;
}

async function getSessionWithRedirectExchange() {
  if (!supabaseClient) return null;

  const { data } = await supabaseClient.auth.getSession();
  if (data.session) return data.session;

  return new Promise((resolve) => {
    let authSubscription;
    const timeoutId = window.setTimeout(() => {
      authSubscription?.unsubscribe();
      resolve(null);
    }, 1800);

    const {
      data: { subscription },
    } = supabaseClient.auth.onAuthStateChange((_event, session) => {
      if (!session) return;
      window.clearTimeout(timeoutId);
      authSubscription?.unsubscribe();
      resolve(session);
    });

    authSubscription = subscription;
  });
}

function initMotion() {
  if (prefersReducedMotion) return;

  let glowX = window.innerWidth / 2;
  let glowY = window.innerHeight / 2;
  let currentGlowX = glowX;
  let currentGlowY = glowY;

  function animate() {
    currentGlowX += (glowX - currentGlowX) * 0.08;
    currentGlowY += (glowY - currentGlowY) * 0.08;

    if (cursorGlow) {
      cursorGlow.style.transform = `translate3d(${currentGlowX - 230}px, ${
        currentGlowY - 230
      }px, 0)`;
    }

    requestAnimationFrame(animate);
  }

  window.addEventListener(
    "pointermove",
    (event) => {
      glowX = event.clientX;
      glowY = event.clientY;
    },
    { passive: true },
  );

  window.addEventListener(
    "pointerleave",
    () => {
      if (cursorGlow) cursorGlow.style.opacity = "0";
    },
    { passive: true },
  );

  window.addEventListener(
    "pointerenter",
    () => {
      if (cursorGlow) cursorGlow.style.opacity = "0.8";
    },
    { passive: true },
  );

  window.addEventListener(
    "scroll",
    () => {
      const scrollTop = window.scrollY;
      const pageHeight = document.documentElement.scrollHeight - window.innerHeight;
      const progress = pageHeight <= 0 ? 0 : scrollTop / pageHeight;

      if (scrollProgress) {
        scrollProgress.style.transform = `scaleX(${progress})`;
      }
    },
    { passive: true },
  );

  animate();

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry, index) => {
        if (!entry.isIntersecting) return;

        entry.target.style.transitionDelay = `${index * 70}ms`;
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      });
    },
    {
      threshold: 0.16,
      rootMargin: "0px 0px -70px 0px",
    },
  );

  document
    .querySelectorAll(
      ".section-head, .summary-card, .profile-card, .submission-card, .latest-card",
    )
    .forEach((el) => {
      el.classList.add("reveal");
      observer.observe(el);
    });
}

async function initSignIn() {
  const signInButton = document.querySelector("#google-sign-in");
  const authStatus = document.querySelector("#auth-status");

  if (!hasSupabaseConfig || !supabaseClient) {
    signInButton.disabled = true;
    setStatus(
      authStatus,
      "Supabase is not configured yet. Add the project URL and anon key in config.js.",
      "error",
    );
    return;
  }

  const session = await getSessionWithRedirectExchange();
  if (session) {
    window.location.replace(dashboardUrl());
    return;
  }

  signInButton.addEventListener("click", async () => {
    signInButton.disabled = true;
    setStatus(authStatus, "Redirecting to Google...");

    const { error } = await supabaseClient.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: dashboardUrl(),
        queryParams: {
          prompt: "select_account",
        },
      },
    });

    if (error) {
      signInButton.disabled = false;
      setStatus(authStatus, error.message, "error");
    }
  });
}

async function loadLatestSubmission(userId) {
  const latestTitle = document.querySelector("#latest-url-title");
  const latestLink = document.querySelector("#latest-url");
  const latestTime = document.querySelector("#latest-url-time");

  const { data, error } = await supabaseClient
    .from(tableName)
    .select("url, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error || !data) return;

  latestTitle.textContent = "Latest submitted URL";
  latestLink.href = data.url;
  latestLink.textContent = data.url;
  latestLink.hidden = false;
  latestTime.textContent = `Submitted ${new Date(data.created_at).toLocaleString()}`;
}

async function initDashboard() {
  const loading = document.querySelector("#dashboard-loading");
  const content = document.querySelector("#dashboard-content");

  if (!hasSupabaseConfig || !supabaseClient) {
    loading.classList.add("setup-warning");
    loading.querySelector(".eyebrow").textContent = "Setup needed";
    loading.querySelector("h1").textContent = "Supabase is not configured.";
    return;
  }

  const session = await getSessionWithRedirectExchange();
  if (!session) {
    window.location.replace(`/?redirect=${encodeURIComponent("/dashboard/")}`);
    return;
  }

  const { user } = session;
  const displayName = getDisplayName(user);
  const avatarUrl = user.user_metadata?.avatar_url || "../assets/Star.png";
  const navUserName = document.querySelector("#nav-user-name");
  const signOutButton = document.querySelector("#sign-out");

  navUserName.textContent = displayName;
  navUserName.hidden = false;
  signOutButton.hidden = false;
  document.querySelector("#dashboard-title").textContent = `Welcome, ${displayName}.`;
  document.querySelector("#profile-name").textContent = displayName;
  document.querySelector("#profile-email").textContent = user.email || "";
  document.querySelector("#profile-avatar").src = avatarUrl;

  loading.hidden = true;
  content.hidden = false;

  await loadLatestSubmission(user.id);

  signOutButton.addEventListener("click", async () => {
    await supabaseClient.auth.signOut();
    window.location.replace("/");
  });

  const form = document.querySelector("#submission-form");
  const input = document.querySelector("#project-url");
  const status = document.querySelector("#submission-status");
  const submitButton = form.querySelector("button[type='submit']");

  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    let url;
    try {
      url = normalizeUrl(input.value.trim());
    } catch (error) {
      setStatus(status, error.message, "error");
      return;
    }

    submitButton.disabled = true;
    setStatus(status, "Saving your project URL...");

    const { error } = await supabaseClient.from(tableName).insert({
      email: user.email,
      name: displayName,
      url,
      user_id: user.id,
    });

    submitButton.disabled = false;

    if (error) {
      setStatus(
        status,
        "Could not save yet. Check the Supabase table and RLS policies.",
        "error",
      );
      console.error(error);
      return;
    }

    input.value = url;
    setStatus(status, "Project URL submitted.", "success");
    await loadLatestSubmission(user.id);
  });
}

initMotion();

if (page === "signin") {
  initSignIn();
}

if (page === "dashboard") {
  initDashboard();
}
