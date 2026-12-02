import { configureStore, createSlice } from "@reduxjs/toolkit";

const navigationSlice = createSlice({
  name: "navigation",
  initialState: {
    expandedSections: {
      area: false,
      users: false,
      recovery: false,
    },
  },
  reducers: {
    toggleSection(state, action) {
      state.expandedSections[action.payload] =
        !state.expandedSections[action.payload];
    },
  },
});

export const { toggleSection } = navigationSlice.actions;

export const store = configureStore({
  reducer: {
    navigation: navigationSlice.reducer,
  },
});
