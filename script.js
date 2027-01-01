const $ = document.querySelector.bind(document);
const statusElement = $("#status");
const statusText = $("#status-text");
const startButton = $("#start-button");
const stopButton = $("#stop-button");
const hint = $("#hint");
const device = $("#device");
const compassDial = $("#compass-dial");
const compassRose = $("#compass-rose");
const compassHeading = $("#compass-heading");
const compassDirection = $("#compass-direction");
const compassSource = $("#compass-source");
const eventCount = $("#event-count");
const readingElements = {
  alpha: $("#alpha"),
  beta: $("#beta"),
  gamma: $("#gamma"),
  absolute: $("#absolute"),
  lastEvent: $("#last-event")
};

let listening = false;
let receivedEvents = 0;
let compassRoseRotation = 0;

function setStatus(state, message) {
  statusElement.dataset.state = state;
  statusText.textContent = message;
}

function showStopButton() {
  startButton.hidden = true;
  stopButton.hidden = false;
  setStatus("listening", "Receiving events");
}

function formatAngle(value) {
  return value === null ? "null" : `${Math.round(value * 10) / 10}`;
}

function normalizeHeading(value) {
  return ((value % 360) + 360) % 360;
}

function setCompassRoseHeading(heading) {
  const currentHeading = normalizeHeading(compassRoseRotation);
  const targetHeading = normalizeHeading(-heading);
  const difference = ((targetHeading - currentHeading + 540) % 360) - 180;
  compassRoseRotation += difference;
  compassRose.style.setProperty("--heading", `${compassRoseRotation}deg`);
}

function updateCompass(event, isAbsoluteEvent = false) {
  let heading;
  let source;

  if (Number.isFinite(event.webkitCompassHeading)) {
    heading = normalizeHeading(event.webkitCompassHeading);
    source = "Platform compass";
  } else if ((isAbsoluteEvent || event.absolute) && Number.isFinite(event.alpha)) {
    heading = normalizeHeading(360 - event.alpha);
    source = "Absolute orientation";
  }

  if (heading === undefined) {
    if (compassDial.dataset.available === "false") {
      compassHeading.textContent = "--";
      compassDirection.textContent = "North reference unavailable";
      compassSource.textContent = "Relative only";
      compassRoseRotation = 0;
      compassRose.style.setProperty("--heading", `${compassRoseRotation}deg`);
      compassDial.setAttribute("aria-label", "Compass heading unavailable; sensor data is relative");
    }
    return;
  }

  const directions = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  const roundedHeading = Math.round(heading) % 360;
  const direction = directions[Math.round(heading / 45) % directions.length];
  compassHeading.textContent = String(roundedHeading);
  compassDirection.textContent = direction;
  compassSource.textContent = source;
  setCompassRoseHeading(heading);
  compassDial.dataset.available = "true";
  compassDial.setAttribute("aria-label", `Compass heading ${roundedHeading} degrees ${direction}`);
}

function handleOrientation(event) {
  receivedEvents += 1;
  eventCount.textContent = `${receivedEvents} ${receivedEvents === 1 ? "event" : "events"}`;
  readingElements.alpha.textContent = formatAngle(event.alpha);
  readingElements.beta.textContent = formatAngle(event.beta);
  readingElements.gamma.textContent = formatAngle(event.gamma);
  readingElements.absolute.textContent = String(event.absolute);
  readingElements.lastEvent.textContent = new Date().toLocaleTimeString();
  updateCompass(event);

  if (event.beta !== null && event.gamma !== null) {
    const beta = Math.max(-45, Math.min(45, event.beta));
    const gamma = Math.max(-45, Math.min(45, event.gamma));
    device.style.setProperty("--beta", `${beta}deg`);
    device.style.setProperty("--gamma", `${gamma}deg`);
  }

  if (receivedEvents === 1) showStopButton();
}

function handleAbsoluteOrientation(event) {
  updateCompass(event, true);
  showStopButton();
}

function stopListening() {
  if (!listening) return;
  window.removeEventListener("deviceorientation", handleOrientation);
  window.removeEventListener("deviceorientationabsolute", handleAbsoluteOrientation);
  listening = false;
  startButton.hidden = false;
  stopButton.hidden = true;
  setStatus("idle", "Not listening");
  hint.textContent = "Stopped listening. The last sensor readings are retained until you start again.";
}

async function startListening() {
  if (!window.isSecureContext) {
    setStatus("error", "Secure context required");
    hint.textContent = "This page is not in a secure context. Open it over HTTPS (or localhost) to access device sensors.";
    return;
  }

  if (!("DeviceOrientationEvent" in window)) {
    setStatus("error", "Not supported");
    hint.textContent = "This browser does not expose the DeviceOrientationEvent API.";
    startButton.disabled = true;
    return;
  }

  try {
    const OrientationEvent = window.DeviceOrientationEvent;
    if (typeof OrientationEvent.requestPermission === "function") {
      setStatus("idle", "Requesting permission");
      const permission = await OrientationEvent.requestPermission();
      if (permission !== "granted") {
        setStatus("error", "Permission denied");
        hint.textContent = "Motion access was not granted. Check this site's browser settings, then try again.";
        return;
      }
    }

    receivedEvents = 0;
    eventCount.textContent = "0 events";
    window.addEventListener("deviceorientation", handleOrientation);
    window.addEventListener("deviceorientationabsolute", handleAbsoluteOrientation);
    listening = true;
    startButton.hidden = true;
    stopButton.hidden = false;
    setStatus("listening", "Waiting for sensor");
    hint.textContent = "Listening for deviceorientation events. Move or tilt your device to see the readings update. If the compass heading is unavailable, check this site's motion sensor permission in Brave settings.";
  } catch (error) {
    setStatus("error", "Could not start");
    hint.textContent = error instanceof Error
      ? `Could not request motion access: ${error.message}`
      : "Could not request motion access. Check browser permissions and try again.";
  }
}

startButton.addEventListener("click", startListening);
stopButton.addEventListener("click", stopListening);

$("#secure-context").textContent = window.isSecureContext ? "Yes" : "No";

if (!window.isSecureContext) {
  hint.textContent = "This page is not in a secure context. Open it over HTTPS (or localhost) to access device sensors.";
}

if (window.isSecureContext && "DeviceOrientationEvent" in window) {
  window.addEventListener("deviceorientation", handleOrientation);
  window.addEventListener("deviceorientationabsolute", handleAbsoluteOrientation);
  listening = true;
  setStatus("listening", "Waiting for sensor");
}
