const { fetchData } = require('./GraphQueries');
const { calcStake } = require('./GraphCalculations');

async function main() {
  let data;
  try {
    data = await fetchData();
    // console.log(JSON.stringify(data, null, 2));
    // console.log(data);
  } catch (error) {
    console.error('Error fetching data:', error);
  }

  const numDelegations = data ? data.tag_0.length : 0;
  for (I = 0; I < numDelegations; I++) {
    const indexerName = data ? data.tag_0[I].indexer.id : 'N/A'; console.log(`Indexer: ${indexerName}`);
    console.table(data ? Object.entries(data).map(([label, stakes]) => {
      const stake = stakes[I];
      return {
        label,
        ...calcStake(stake)
      };
    }) : []);
  }
}

main();