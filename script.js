const $ = document.querySelector.bind(document);
const statusElement = $("#status");
const statusText = $("#status-text");
const permissionButton = $("#permission-button");
const permissionStatus = $("#permission-status");
const OrientationEvent = window.DeviceOrientationEvent;
const canRequestPermission = typeof OrientationEvent?.requestPermission === "function";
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

let receivedEvents = 0;
let hasReceivedEvents = false;
let listening = false;
let compassRoseRotation = 0;

function setStatus(state, message) {
  statusElement.dataset.state = state;
  statusText.textContent = message;
}

function setPermissionStatus(state) {
  permissionStatus.textContent = `Permission: ${state}`;
  permissionStatus.hidden = false;
}

function showReceivingStatus() {
  permissionButton.hidden = true;
  setPermissionStatus(canRequestPermission ? "granted" : "not needed");
  setStatus("listening", "Receiving events");
}

function startListening() {
  if (listening) return;
  window.addEventListener("deviceorientation", handleOrientation);
  window.addEventListener("deviceorientationabsolute", handleAbsoluteOrientation);
  listening = true;
}

function stopListening() {
  if (!listening) return;
  window.removeEventListener("deviceorientation", handleOrientation);
  window.removeEventListener("deviceorientationabsolute", handleAbsoluteOrientation);
  listening = false;
  hasReceivedEvents = false;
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
  const isFirstEvent = !hasReceivedEvents;
  hasReceivedEvents = true;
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

  if (isFirstEvent) showReceivingStatus();
}

function handleAbsoluteOrientation(event) {
  const isFirstEvent = !hasReceivedEvents;
  hasReceivedEvents = true;
  updateCompass(event, true);
  if (isFirstEvent) showReceivingStatus();
}

function showPermissionFailure(status, message, permissionState) {
  if (hasReceivedEvents) {
    showReceivingStatus();
    return;
  }

  permissionButton.hidden = false;
  permissionStatus.hidden = permissionState === undefined;
  if (permissionState !== undefined) setPermissionStatus(permissionState);
  setStatus("error", status);
  hint.textContent = message;
}

async function requestOrientationPermission() {
  if (!window.isSecureContext) {
    setStatus("error", "Secure context required");
    hint.textContent = "This page is not in a secure context. Open it over HTTPS (or localhost) to access device sensors.";
    return;
  }

  if (!canRequestPermission) {
    permissionButton.hidden = true;
    setPermissionStatus("not needed");
    return;
  }

  permissionButton.disabled = true;
  setPermissionStatus("checking");
  setStatus("idle", "Requesting permission");
  try {
    const permission = await OrientationEvent.requestPermission();
    if (permission !== "granted") {
      stopListening();
      showPermissionFailure("Permission denied", "Motion access was not granted. Tap Request permission to try again.", "denied");
      return;
    }

    console.log("Motion access granted");
    startListening();
    permissionButton.hidden = true;
    setPermissionStatus("granted");
    setStatus("listening", hasReceivedEvents ? "Receiving events" : "Waiting for sensor");
    hint.textContent = "Listening for deviceorientation events. Move or tilt your device to see the readings update. If the compass heading is unavailable, check this site's motion sensor permission in browser settings.";
  } catch (error) {
    const message = error instanceof Error
      ? `Could not request motion access: ${error.message}. Tap Request permission to try again.`
      : "Could not request motion access. Tap Request permission to try again.";
    showPermissionFailure("Permission request failed", message);
  } finally {
    permissionButton.disabled = false;
  }
}

permissionButton.addEventListener("click", requestOrientationPermission);

$("#secure-context").textContent = window.isSecureContext ? "Yes" : "No";

if (!window.isSecureContext) {
  setPermissionStatus("not needed");
  hint.textContent = "This page is not in a secure context. Open it over HTTPS (or localhost) to access device sensors.";
} else if (!("DeviceOrientationEvent" in window)) {
  setPermissionStatus("not needed");
  setStatus("error", "Not supported");
  hint.textContent = "This browser does not expose the DeviceOrientationEvent API.";
} else {
  startListening();
  setStatus("listening", "Waiting for sensor");

  if (canRequestPermission) {
    requestOrientationPermission();
  } else {
    setPermissionStatus("not needed");
    console.log("Motion access does not require permission");
  }
}
