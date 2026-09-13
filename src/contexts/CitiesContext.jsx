import {
  createContext,
  useEffect,
  useContext,
  useReducer,
  useCallback,
} from "react";

const BASE_URL = "http://localhost:9000";

const CitiesContext = createContext();

const initialState = {
  cities: [],
  isLoading: false,
  currentCity: {},
  error: "",
};

function reducer(state, action) {
  switch (action.type) {
    case "loading":
      return { ...state, isLoading: true };

    case "cities/loaded":
      return {
        ...state,
        isLoading: false,
        cities: action.payload,
      };

    case "city/loaded":
      return { ...state, isLoading: false, currentCity: action.payload };

    case "city/created":
      return {
        ...state,
        isLoading: false,
        cities: [...state.cities, action.payload],
        currentCity: action.payload,
      };

    case "city/deleted":
      return {
        ...state,
        isLoading: false,
        cities: state.cities.filter((city) => String(city.id) !== String(action.payload)),
        currentCity: {},
      };

    case "rejected":
      return {
        ...state,
        isLoading: false,
        error: action.payload,
      };

    default:
      throw new Error("Unknown action type");
  }
}

function CitiesProvider({ children }) {
  const [{ cities, isLoading, currentCity, error }, dispatch] = useReducer(
    reducer,
    initialState
  );

  useEffect(function () {
    async function fetchCities() {
      dispatch({ type: "loading" });

      // Check localStorage first
      const stored = localStorage.getItem("worldwise_cities");
      if (stored) {
        try {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed) && parsed.length > 0) {
            dispatch({ type: "cities/loaded", payload: parsed });
            return;
          }
        } catch {
          // ignore parsing error, proceed to fetch
        }
      }

      try {
        const res = await fetch(`${BASE_URL}/cities`);
        if (!res.ok) throw new Error("Local server not responding");
        const data = await res.json();
        const citiesList = Array.isArray(data) ? data : data.cities || [];
        localStorage.setItem("worldwise_cities", JSON.stringify(citiesList));
        dispatch({ type: "cities/loaded", payload: citiesList });
      } catch {
        // Production / offline fallback from bundled static asset
        try {
          const fallbackRes = await fetch("/cities.json");
          const fallbackData = await fallbackRes.json();
          const citiesList = Array.isArray(fallbackData) ? fallbackData : fallbackData.cities || [];
          localStorage.setItem("worldwise_cities", JSON.stringify(citiesList));
          dispatch({ type: "cities/loaded", payload: citiesList });
        } catch {
          dispatch({
            type: "rejected",
            payload: "There was an error loading cities...",
          });
        }
      }
    }
    fetchCities();
  }, []);

  const getCity = useCallback(
    async function getCity(id) {
      if (String(id) === String(currentCity.id)) return;

      dispatch({ type: "loading" });

      try {
        const res = await fetch(`${BASE_URL}/cities/${id}`);
        if (!res.ok) throw new Error("Local city fetch failed");
        const data = await res.json();
        dispatch({ type: "city/loaded", payload: data });
      } catch {
        // Fallback: search in existing cities list or localStorage
        const stored = localStorage.getItem("worldwise_cities");
        const list = stored ? JSON.parse(stored) : cities;
        const found = list.find((c) => String(c.id) === String(id));
        if (found) {
          dispatch({ type: "city/loaded", payload: found });
        } else {
          dispatch({
            type: "rejected",
            payload: "There was an error loading the city...",
          });
        }
      }
    },
    [currentCity.id, cities]
  );

  async function createCity(newCity) {
    dispatch({ type: "loading" });

    try {
      const res = await fetch(`${BASE_URL}/cities`, {
        method: "POST",
        body: JSON.stringify(newCity),
        headers: {
          "Content-Type": "application/json",
        },
      });
      if (!res.ok) throw new Error("Server POST failed");
      const data = await res.json();

      dispatch({ type: "city/created", payload: data });
      const updated = [...cities, data];
      localStorage.setItem("worldwise_cities", JSON.stringify(updated));
    } catch {
      // Local fallback creation
      const created = {
        ...newCity,
        id: newCity.id || Date.now(),
      };
      dispatch({ type: "city/created", payload: created });
      const updated = [...cities, created];
      localStorage.setItem("worldwise_cities", JSON.stringify(updated));
    }
  }

  async function deleteCity(id) {
    dispatch({ type: "loading" });

    try {
      await fetch(`${BASE_URL}/cities/${id}`, {
        method: "DELETE",
      });

      dispatch({ type: "city/deleted", payload: id });
      const updated = cities.filter((city) => String(city.id) !== String(id));
      localStorage.setItem("worldwise_cities", JSON.stringify(updated));
    } catch {
      // Local fallback deletion
      dispatch({ type: "city/deleted", payload: id });
      const updated = cities.filter((city) => String(city.id) !== String(id));
      localStorage.setItem("worldwise_cities", JSON.stringify(updated));
    }
  }

  return (
    <CitiesContext.Provider
      value={{
        cities,
        isLoading,
        currentCity,
        error,
        getCity,
        createCity,
        deleteCity,
      }}
    >
      {children}
    </CitiesContext.Provider>
  );
}

function useCities() {
  const context = useContext(CitiesContext);
  if (context === undefined)
    throw new Error("CitiesContext was used outside the CitiesProvider");
  return context;
}

export { CitiesProvider, useCities };
