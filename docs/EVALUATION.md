# Offline evaluation

100/100 executed. 100/100 matched independently computed values within 0.0001. Mean response time including SQLite snapshot creation: 44.0 ms. Unsupported questions declined: 3/3.

The benchmark covers four aggregations across five measures and five cities. It does not measure general conversational accuracy.

Monthly revenue holdout errors

- Naive: MAE 759,952.91, RMSE 859,190.81
- Moving average: MAE 718,164.15, RMSE 815,195.73
- Linear regression: MAE 674,950.76, RMSE 778,435.28
- Random forest: MAE 720,832.55, RMSE 817,820.48
- XGBoost: MAE 749,993.31, RMSE 848,165.16
- ARIMA: MAE 758,365.54, RMSE 857,424.90